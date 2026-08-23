// Build Orca from the current checkout and install it into /Applications.
//
// Why not build:mac: that produces dmg + zip for both architectures, which is pure overhead
// when the goal is "run my branch locally". This builds --dir for the host arch only and
// copies the bundle into place.
//
// Usage: pnpm run install:mac [--skip-build] [--dest <dir>]

import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const APP_NAME = 'Orca.app'
const PNPM = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

function parseArgs(argv) {
  const destIndex = argv.indexOf('--dest')
  if (destIndex !== -1 && !argv[destIndex + 1]) {
    throw new Error('--dest needs a directory')
  }
  return {
    skipBuild: argv.includes('--skip-build'),
    destDir: destIndex === -1 ? '/Applications' : resolve(argv[destIndex + 1])
  }
}

/**
 * PIDs of the app itself running out of this bundle. Overwriting a live .app corrupts it.
 *
 * Why only Contents/MacOS/<exe>, not every process under the bundle: Orca deliberately leaves an
 * orphaned helper (and a crashpad handler) alive after quit so open terminals survive, so a
 * bundle-wide match never reaches zero and the install would wait forever. Those orphans are safe
 * to leave running — the swap below renames the old bundle aside instead of writing over it, so
 * their already-open inodes stay valid.
 *
 * Why no `$` anchor: macOS pgrep -f does not honour one here — an anchored pattern matches nothing
 * even against an exact full command line. The lowercase MacOS/orca-* helpers don't collide.
 */
function pidsRunningFrom(appPath) {
  const executable = APP_NAME.replace(/\.app$/, '')
  try {
    return execFileSync('pgrep', ['-f', `^${appPath}/Contents/MacOS/${executable}`], {
      encoding: 'utf8'
    })
      .trim()
      .split('\n')
      .filter(Boolean)
  } catch {
    // Why: pgrep exits 1 when nothing matches, which execFileSync throws on.
    return []
  }
}

/** electron-builder names the --dir output `mac-<arch>`, except x64 which is bare `mac`. */
function findBuiltApp() {
  const distDir = resolve('dist')
  const candidates = [`mac-${process.arch}`, 'mac', 'mac-universal']
  const scanned = existsSync(distDir)
    ? readdirSync(distDir).filter((entry) => entry.startsWith('mac'))
    : []
  for (const dir of [...candidates, ...scanned]) {
    const appPath = join(distDir, dir, APP_NAME)
    if (existsSync(appPath)) {
      return appPath
    }
  }
  throw new Error(`No ${APP_NAME} found under ${distDir}. Run without --skip-build.`)
}

function main() {
  if (process.platform !== 'darwin') {
    throw new Error('install:mac only runs on macOS.')
  }
  const { skipBuild, destDir } = parseArgs(process.argv.slice(2))
  if (!existsSync(destDir)) {
    throw new Error(`Destination does not exist: ${destDir}`)
  }
  const destApp = join(destDir, APP_NAME)

  // Why: check before building, so a running app fails in seconds instead of after a full build.
  const running = pidsRunningFrom(destApp)
  if (running.length > 0) {
    throw new Error(
      `${destApp} is running (pids ${running.join(', ')}). Quit Orca first, then re-run.`
    )
  }

  if (!skipBuild) {
    // Why: build:mac already chains typecheck, the renderer/CLI/relay builds and the three
    // Swift helpers the mac package needs; --dir/--arch just narrow its final electron-builder call.
    execFileSync(PNPM, ['run', 'build:mac', '--', '--dir', `--${process.arch}`], {
      stdio: 'inherit'
    })
  }

  const builtApp = findBuiltApp()
  // Why: re-check — a build takes minutes, and the user may have relaunched Orca meanwhile.
  const stillRunning = pidsRunningFrom(destApp)
  if (stillRunning.length > 0) {
    throw new Error(
      `${destApp} was relaunched during the build (pids ${stillRunning.join(', ')}). ` +
        'Quit Orca and re-run with --skip-build.'
    )
  }

  // Why: move the old bundle aside rather than deleting it, so a failed copy is recoverable.
  const previousApp = `${destApp}.previous`
  rmSync(previousApp, { recursive: true, force: true })
  const hadPrevious = existsSync(destApp)
  if (hadPrevious) {
    renameSync(destApp, previousApp)
  }
  try {
    // Why: ditto, not cp -R — it preserves the framework symlinks and signature metadata
    // an .app bundle needs to stay launchable.
    execFileSync('ditto', [builtApp, destApp], { stdio: 'inherit' })
  } catch (error) {
    rmSync(destApp, { recursive: true, force: true })
    if (hadPrevious) {
      renameSync(previousApp, destApp)
    }
    throw error
  }
  rmSync(previousApp, { recursive: true, force: true })
  console.log(`[install:mac] installed ${builtApp} -> ${destApp}`)
}

try {
  main()
} catch (error) {
  // Why: every throw here is an operator-facing precondition, not a bug — a stack trace buries it.
  console.error(`[install:mac] ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
