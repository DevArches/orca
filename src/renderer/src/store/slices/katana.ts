import type { StateCreator } from 'zustand'
import type { AppState } from '../types'
import type {
  KatanaAccount,
  KatanaAccountSelection,
  KatanaConnectArgs,
  KatanaConnectionStatus
} from '../../../../shared/katana-types'
import {
  katanaConnect,
  katanaDisconnect,
  katanaSelectAccount,
  katanaStatus,
  katanaTestConnection
} from '@/runtime/runtime-katana-client'
import { getProviderRuntimeContextKey } from '@/lib/provider-runtime-context'

const DISCONNECTED: KatanaConnectionStatus = {
  connected: false,
  accounts: [],
  activeAccountId: null,
  selectedAccountId: null
}

// Why: a slow status probe must never overwrite a newer one, and a connect/disconnect
// must invalidate probes already in flight. Both are ordinary here — the settings pane
// refreshes on mount while the user is still typing into the connect dialog.
let statusReadGeneration = 0
let mutationGeneration = 0

function isStale(reads: number, mutations: number): boolean {
  return reads !== statusReadGeneration || mutations !== mutationGeneration
}

function sameStatus(a: KatanaConnectionStatus, b: KatanaConnectionStatus): boolean {
  return (
    a.connected === b.connected &&
    a.credentialError === b.credentialError &&
    a.activeAccountId === b.activeAccountId &&
    a.selectedAccountId === b.selectedAccountId &&
    a.accounts.length === b.accounts.length &&
    a.accounts.every((account, index) => account.id === b.accounts[index]?.id)
  )
}

export type KatanaSlice = {
  katanaStatus: KatanaConnectionStatus
  katanaStatusChecked: boolean
  katanaStatusContextKey: string | null

  checkKatanaConnection: () => Promise<void>
  connectKatana: (
    args: KatanaConnectArgs
  ) => Promise<{ ok: true; account: KatanaAccount } | { ok: false; error: string }>
  disconnectKatana: (accountId?: string) => Promise<void>
  selectKatanaAccount: (accountId: KatanaAccountSelection) => Promise<void>
  testKatanaConnection: (
    accountId?: string
  ) => Promise<{ ok: true; account: KatanaAccount } | { ok: false; error: string }>
}

export const createKatanaSlice: StateCreator<AppState, [], [], KatanaSlice> = (set, get) => ({
  katanaStatus: DISCONNECTED,
  katanaStatusChecked: false,
  katanaStatusContextKey: null,

  checkKatanaConnection: async () => {
    const contextKey = getProviderRuntimeContextKey(get().settings)
    const reads = (statusReadGeneration += 1)
    const mutations = mutationGeneration
    // A different runtime host owns a different set of accounts; show "checking"
    // rather than the previous host's answer.
    if (get().katanaStatusContextKey !== contextKey) {
      set({ katanaStatusChecked: false })
    }
    try {
      const status = await katanaStatus(get().settings)
      if (isStale(reads, mutations)) {
        return
      }
      set({
        katanaStatus: sameStatus(get().katanaStatus, status) ? get().katanaStatus : status,
        katanaStatusChecked: true,
        katanaStatusContextKey: contextKey
      })
    } catch {
      if (isStale(reads, mutations)) {
        return
      }
      set({
        katanaStatus: get().katanaStatus.connected ? DISCONNECTED : get().katanaStatus,
        katanaStatusChecked: true,
        katanaStatusContextKey: contextKey
      })
    }
  },

  connectKatana: async (args) => {
    mutationGeneration += 1
    const result = await katanaConnect(get().settings, args)
    if (result.ok) {
      await get().checkKatanaConnection()
    }
    return result
  },

  disconnectKatana: async (accountId) => {
    mutationGeneration += 1
    await katanaDisconnect(get().settings, accountId)
    await get().checkKatanaConnection()
  },

  selectKatanaAccount: async (accountId) => {
    mutationGeneration += 1
    const status = await katanaSelectAccount(get().settings, accountId)
    set({
      katanaStatus: status,
      katanaStatusChecked: true,
      katanaStatusContextKey: getProviderRuntimeContextKey(get().settings)
    })
  },

  testKatanaConnection: async (accountId) => katanaTestConnection(get().settings, accountId)
})
