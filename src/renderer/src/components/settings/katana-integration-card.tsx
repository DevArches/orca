import { useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, Unlink } from 'lucide-react'
import { KatanaConnectDialog } from '@/components/katana-connect-dialog'
import { KatanaIcon } from '@/components/icons/KatanaIcon'
import { Button } from '@/components/ui/button'
import { useMountedRef } from '@/hooks/useMountedRef'
import {
  getProviderRuntimeContextKey,
  hasRemoteProviderRuntime
} from '@/lib/provider-runtime-context'
import { useAppStore } from '@/store'
import { IntegrationCardDetails, IntegrationCardShell } from './integration-card-shell'
import { useIntegrationSubordinateRowClass } from './integration-card-presentation'
import { getProviderAccountScope } from './provider-account-scope'
import { ProviderHostScopeControl } from './ProviderHostScopeControl'
import { KATANA_INTEGRATION_SECTION_ID } from './task-provider-integration-section-ids'
import { translate } from '@/i18n/i18n'

type VerificationResult = { state: 'ok' | 'error'; error?: string }

export function KatanaIntegrationCard(): React.JSX.Element {
  const katanaStatus = useAppStore((s) => s.katanaStatus)
  const katanaStatusChecked = useAppStore((s) => s.katanaStatusChecked)
  const katanaStatusContextKey = useAppStore((s) => s.katanaStatusContextKey)
  const checkKatanaConnection = useAppStore((s) => s.checkKatanaConnection)
  const disconnectKatana = useAppStore((s) => s.disconnectKatana)
  const testKatanaConnection = useAppStore((s) => s.testKatanaConnection)
  const settings = useAppStore((s) => s.settings)
  const mountedRef = useMountedRef()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [testingAccountId, setTestingAccountId] = useState<string | null>(null)
  const [testResultByAccount, setTestResultByAccount] = useState<
    Record<string, VerificationResult>
  >({})

  const contextMatches = katanaStatusContextKey === getProviderRuntimeContextKey(settings)
  const checking = !contextMatches || !katanaStatusChecked
  const connected = contextMatches && katanaStatus.connected
  const accounts = katanaStatus.accounts ?? []
  const accountScope = getProviderAccountScope(settings)
  const credentialCopy = hasRemoteProviderRuntime(settings)
    ? translate(
        'auto.components.settings.katana.integration.card.credentialsRemote',
        'Connect Katana with its MCP endpoint and a personal access token. Credentials are sent to the selected remote runtime and stored there with runtime-supported encryption.'
      )
    : translate(
        'auto.components.settings.katana.integration.card.credentialsLocal',
        'Connect Katana with its MCP endpoint and a personal access token. Credentials are stored locally and encrypted when local runtime storage supports it.'
      )
  const subordinateRowClass = useIntegrationSubordinateRowClass('flex items-center gap-3')
  const accountScopeRowClass = useIntegrationSubordinateRowClass('text-xs')

  const handleDisconnect = async (accountId?: string): Promise<void> => {
    await disconnectKatana(accountId)
    if (mountedRef.current) {
      setTestResultByAccount({})
    }
  }

  const handleTest = async (accountId: string): Promise<void> => {
    setTestingAccountId(accountId)
    setTestResultByAccount((prev) => {
      const next = { ...prev }
      delete next[accountId]
      return next
    })
    const result = await testKatanaConnection(accountId)
    if (!mountedRef.current) {
      return
    }
    setTestResultByAccount((prev) => ({
      ...prev,
      [accountId]: result.ok ? { state: 'ok' } : { state: 'error', error: result.error }
    }))
    setTestingAccountId(null)
  }

  return (
    <IntegrationCardShell
      settingsSectionId={KATANA_INTEGRATION_SECTION_ID}
      icon={<KatanaIcon className="size-5" />}
      name="Katana"
      description={
        connected
          ? translate(
              'auto.components.settings.katana.integration.card.connectedDescription',
              '{{value0}} server{{value1}} connected',
              { value0: accounts.length || 1, value1: (accounts.length || 1) === 1 ? '' : 's' }
            )
          : checking
            ? translate(
                'auto.components.settings.katana.integration.card.checkingDescription',
                'Checking Katana access before showing setup actions.'
              )
            : translate(
                'auto.components.settings.katana.integration.card.setupDescription',
                'Browse Katana work items and start workspaces from them.'
              )
      }
      checking={checking}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? translate(
              'auto.components.settings.task.tracker.integration.cards.statusConnected',
              'Connected'
            )
          : translate(
              'auto.components.settings.task.tracker.integration.cards.statusNotConnected',
              'Not connected'
            )
      }
      actions={
        !checking ? (
          <Button
            variant={connected ? 'outline' : 'default'}
            size="sm"
            onClick={() => setDialogOpen(true)}
          >
            {connected
              ? translate(
                  'auto.components.settings.katana.integration.card.addServer',
                  'Add Katana server'
                )
              : translate(
                  'auto.components.settings.katana.integration.card.connect',
                  'Connect Katana'
                )}
          </Button>
        ) : null
      }
    >
      <IntegrationCardDetails>
        <ProviderHostScopeControl
          labelPrefix={translate(
            'auto.components.settings.task.tracker.integration.cards.account_scope_prefix',
            'Account scope'
          )}
          scope={accountScope}
          className={accountScopeRowClass}
        />
        {/* A saved-but-undecryptable token still reports connected, so name it. */}
        {katanaStatus.credentialError ? (
          <p className="flex items-center gap-1.5 text-xs text-destructive">
            <AlertCircle className="size-3.5 shrink-0" />
            {katanaStatus.credentialError}
          </p>
        ) : null}
        {connected && accounts.length > 0 ? (
          <div className="space-y-2">
            {accounts.map((account) => {
              const testResult = testResultByAccount[account.id]
              const testing = testingAccountId === account.id
              return (
                <div key={account.id} className={subordinateRowClass}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{account.label}</p>
                    <p className="truncate text-xs text-muted-foreground">{account.baseUrl}</p>
                  </div>
                  {testResult?.state === 'ok' ? (
                    <span className="flex shrink-0 items-center gap-1 text-xs text-status-success">
                      <CheckCircle2 className="size-3.5" />
                      {translate(
                        'auto.components.settings.task.tracker.integration.cards.a2c0015fb8',
                        'Verified'
                      )}
                    </span>
                  ) : null}
                  {testResult?.state === 'error' ? (
                    <span className="flex min-w-0 max-w-[220px] shrink items-center gap-1 truncate text-xs text-destructive">
                      <AlertCircle className="size-3.5 shrink-0" />
                      <span className="truncate">{testResult.error}</span>
                    </span>
                  ) : null}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void handleTest(account.id)}
                    disabled={testing}
                  >
                    {testing ? (
                      <>
                        <LoaderCircle className="size-3.5 mr-1.5 animate-spin" />
                        {translate(
                          'auto.components.settings.task.tracker.integration.cards.3e7c10d286',
                          'Testing...'
                        )}
                      </>
                    ) : (
                      translate(
                        'auto.components.settings.task.tracker.integration.cards.c24e56c532',
                        'Test'
                      )
                    )}
                  </Button>
                  <button
                    onClick={() => void handleDisconnect(account.id)}
                    aria-label={translate(
                      'auto.components.settings.task.tracker.integration.cards.dd3529015d',
                      'Disconnect {{value0}}',
                      { value0: account.label }
                    )}
                    className="rounded-md p-1 text-muted-foreground/50 transition-colors hover:text-destructive"
                  >
                    <Unlink className="size-3.5" />
                  </button>
                </div>
              )
            })}
            <p className="text-[11px] text-muted-foreground/70">
              {translate(
                'auto.components.settings.katana.integration.card.singleTokenHint',
                'Each connected Katana server has one personal access token stored by the active runtime.'
              )}
            </p>
          </div>
        ) : connected ? (
          <>
            <p className="text-xs text-muted-foreground">
              {translate(
                'auto.components.settings.katana.integration.card.staleHint',
                'Katana is connected for this runtime. Re-check if the server list looks stale.'
              )}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => void checkKatanaConnection()}>
                {translate(
                  'auto.components.settings.task.tracker.integration.cards.c90f2ef419',
                  'Re-check'
                )}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void handleDisconnect()}>
                {translate(
                  'auto.components.settings.task.tracker.integration.cards.disconnect_all',
                  'Disconnect'
                )}
              </Button>
            </div>
          </>
        ) : !checking ? (
          <>
            <p className="text-xs text-muted-foreground">{credentialCopy}</p>
            <Button variant="ghost" size="sm" onClick={() => void checkKatanaConnection()}>
              {translate(
                'auto.components.settings.task.tracker.integration.cards.c90f2ef419',
                'Re-check'
              )}
            </Button>
          </>
        ) : null}
      </IntegrationCardDetails>

      <KatanaConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConnected={() => setTestResultByAccount({})}
        overlayClassName="z-[110]"
        contentClassName="z-[120]"
      />
    </IntegrationCardShell>
  )
}
