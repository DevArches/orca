// @vitest-environment happy-dom

import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getProviderRuntimeContextKey } from '@/lib/provider-runtime-context'
import { KatanaIntegrationCard } from './katana-integration-card'

type StoreState = {
  katanaStatus: {
    connected: boolean
    accounts?: { id: string; baseUrl: string; label: string }[]
    credentialError?: string
  }
  katanaStatusChecked: boolean
  katanaStatusContextKey: string | null
  checkKatanaConnection: () => Promise<void>
  disconnectKatana: (accountId?: string) => Promise<void>
  testKatanaConnection: (accountId: string) => Promise<{ ok: boolean; error?: string }>
  settings: { activeRuntimeEnvironmentId: string | null }
  openSettingsPage: () => void
  openSettingsTarget: (target: { pane: string; repoId: string | null }) => void
}

const mocks = vi.hoisted(() => ({
  store: { current: null as StoreState | null }
}))

vi.mock('@/store', () => ({
  useAppStore: (selector: (state: StoreState) => unknown) => {
    if (!mocks.store.current) {
      throw new Error('Store state was not installed')
    }
    return selector(mocks.store.current)
  }
}))

vi.mock('@/components/katana-connect-dialog', () => ({
  KatanaConnectDialog: ({ onConnected }: { onConnected?: () => void }) => (
    <button type="button" data-testid="simulate-katana-connected" onClick={onConnected}>
      Simulate Katana connected
    </button>
  )
}))

let root: Root | null = null
let container: HTMLDivElement | null = null

function installStore(
  settings: StoreState['settings'],
  overrides: Partial<StoreState> = {}
): StoreState {
  const state: StoreState = {
    katanaStatus: {
      connected: true,
      accounts: [
        { id: 'account-1', baseUrl: 'https://katana.example.com/mcp', label: 'Qubidu Katana' }
      ]
    },
    katanaStatusChecked: true,
    katanaStatusContextKey: getProviderRuntimeContextKey(settings),
    checkKatanaConnection: vi.fn(async () => {}),
    disconnectKatana: vi.fn(async () => {}),
    testKatanaConnection: vi.fn(async () => ({ ok: true })),
    settings,
    openSettingsPage: vi.fn(),
    openSettingsTarget: vi.fn(),
    ...overrides
  }
  mocks.store.current = state
  return state
}

async function renderCard(): Promise<HTMLDivElement> {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root?.render(<KatanaIntegrationCard />)
  })
  return container
}

function findButton(rendered: HTMLDivElement, label: string): HTMLButtonElement | undefined {
  return Array.from(rendered.querySelectorAll('button')).find(
    (button) => button.textContent === label
  )
}

describe('KatanaIntegrationCard', () => {
  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount()
      })
    }
    root = null
    container?.remove()
    container = null
    mocks.store.current = null
  })

  it('shows remote-server account ownership and the connected endpoint', async () => {
    const state = installStore({ activeRuntimeEnvironmentId: 'runtime-1' })

    const rendered = await renderCard()

    expect(rendered.querySelector('[data-settings-section="integrations-katana"]')).not.toBeNull()
    expect(rendered.textContent).toContain('Account scope: Remote server: runtime-1')
    expect(rendered.textContent).toContain('Qubidu Katana')
    expect(rendered.textContent).toContain('https://katana.example.com/mcp')

    await act(async () => {
      findButton(rendered, 'Open Remote Servers')?.dispatchEvent(
        new MouseEvent('click', { bubbles: true })
      )
    })

    expect(state.openSettingsPage).toHaveBeenCalledTimes(1)
    expect(state.openSettingsTarget).toHaveBeenCalledWith({
      pane: 'servers',
      repoId: null,
      sectionId: 'default-runtime'
    })
  })

  it('verifies the stored token only when the user asks', async () => {
    const state = installStore({ activeRuntimeEnvironmentId: null })

    const rendered = await renderCard()
    expect(state.testKatanaConnection).not.toHaveBeenCalled()

    await act(async () => {
      findButton(rendered, 'Test')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(state.testKatanaConnection).toHaveBeenCalledWith('account-1')
    expect(rendered.textContent).toContain('Verified')
  })

  it('names a stored token it cannot decrypt instead of only looking connected', async () => {
    installStore(
      { activeRuntimeEnvironmentId: null },
      {
        katanaStatus: {
          connected: true,
          accounts: [
            { id: 'account-1', baseUrl: 'https://katana.example.com/mcp', label: 'Qubidu Katana' }
          ],
          credentialError: 'Stored token could not be decrypted'
        }
      }
    )

    const rendered = await renderCard()

    expect(rendered.textContent).toContain('Stored token could not be decrypted')
  })

  it('offers a re-check instead of connection details while disconnected', async () => {
    const state = installStore(
      { activeRuntimeEnvironmentId: null },
      { katanaStatus: { connected: false, accounts: [] } }
    )

    const rendered = await renderCard()

    expect(rendered.textContent).toContain('Not connected')
    expect(rendered.textContent).toContain('personal access token')

    await act(async () => {
      findButton(rendered, 'Re-check')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })

    expect(state.checkKatanaConnection).toHaveBeenCalledTimes(1)
  })
})
