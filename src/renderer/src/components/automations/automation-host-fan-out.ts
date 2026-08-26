import type { Automation, AutomationRun } from '../../../../shared/automations-types'
import { getLocalExecutionHostLabel } from '../../../../shared/execution-host'
import {
  getAutomationHostTargetKey,
  listAutomationRunsForTarget,
  listAutomationsForTarget,
  type AutomationHostTarget
} from './automation-host-client'

export type AutomationHostSource = {
  key: string
  label: string
  target: AutomationHostTarget
}

export type AutomationHostFanOutResult = {
  automations: Automation[]
  runs: AutomationRun[]
  sourceKeyByAutomationId: ReadonlyMap<string, string>
  sourceByKey: ReadonlyMap<string, AutomationHostSource>
  unreachable: readonly AutomationHostSource[]
}

/** Local first, then every paired runtime server, in the order the store lists them. */
export function buildAutomationHostSources(
  runtimeEnvironments: readonly { id: string; name: string }[]
): AutomationHostSource[] {
  const localTarget: AutomationHostTarget = { kind: 'local' }
  const sources: AutomationHostSource[] = [
    {
      key: getAutomationHostTargetKey(localTarget),
      label: getLocalExecutionHostLabel(),
      target: localTarget
    }
  ]
  for (const environment of runtimeEnvironments) {
    const target: AutomationHostTarget = { kind: 'environment', environmentId: environment.id }
    sources.push({ key: getAutomationHostTargetKey(target), label: environment.name, target })
  }
  return sources
}

export async function fetchAutomationsAcrossHosts(
  sources: readonly AutomationHostSource[]
): Promise<AutomationHostFanOutResult> {
  // Why: a sleeping server must not blank the list. Settle per source and report
  // which ones failed, rather than letting one rejection lose every host's rows.
  const settled = await Promise.all(
    sources.map(async (source) => {
      try {
        const [automations, runs] = await Promise.all([
          listAutomationsForTarget(source.target),
          listAutomationRunsForTarget(source.target)
        ])
        return { source, automations, runs, ok: true as const }
      } catch {
        return { source, automations: [], runs: [], ok: false as const }
      }
    })
  )

  const automations: Automation[] = []
  const runs: AutomationRun[] = []
  const sourceKeyByAutomationId = new Map<string, string>()
  const sourceByKey = new Map<string, AutomationHostSource>()
  const unreachable: AutomationHostSource[] = []

  for (const entry of settled) {
    sourceByKey.set(entry.source.key, entry.source)
    if (!entry.ok) {
      unreachable.push(entry.source)
      continue
    }
    for (const automation of entry.automations) {
      // Why: ids are only unique per host. First source wins, so a collision cannot
      // silently retarget a row's edit/delete/run at a different machine.
      if (sourceKeyByAutomationId.has(automation.id)) {
        continue
      }
      sourceKeyByAutomationId.set(automation.id, entry.source.key)
      automations.push(automation)
    }
    runs.push(...entry.runs)
  }

  return { automations, runs, sourceKeyByAutomationId, sourceByKey, unreachable }
}

/**
 * The host an automation was actually fetched from. Not derivable from the
 * automation: a remote server's own automations carry runContext.hostId 'local',
 * meaning local *to that server*, which would resolve to this desktop.
 */
export function getAutomationSourceTarget(
  automationId: string,
  result: Pick<AutomationHostFanOutResult, 'sourceKeyByAutomationId' | 'sourceByKey'>,
  fallback: AutomationHostTarget
): AutomationHostTarget {
  const key = result.sourceKeyByAutomationId.get(automationId)
  return (key ? result.sourceByKey.get(key)?.target : undefined) ?? fallback
}

/** Row labels, for the same reason: runContext.hostId cannot name the owning host. */
export function buildAutomationSourceLabels(
  result: Pick<AutomationHostFanOutResult, 'sourceKeyByAutomationId' | 'sourceByKey'>
): ReadonlyMap<string, string> {
  const labels = new Map<string, string>()
  for (const [automationId, key] of result.sourceKeyByAutomationId) {
    const label = result.sourceByKey.get(key)?.label
    if (label) {
      labels.set(automationId, label)
    }
  }
  return labels
}
