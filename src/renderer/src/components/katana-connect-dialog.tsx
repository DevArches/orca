import { useId, useMemo, useState } from 'react'
import { LoaderCircle, Lock } from 'lucide-react'
import { getActiveRuntimeTarget } from '@/runtime/runtime-rpc-client'
import { useAppStore } from '@/store'
import { useMountedRef } from '@/hooks/useMountedRef'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { translate } from '@/i18n/i18n'

type KatanaConnectDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConnected?: () => void
  overlayClassName?: string
  contentClassName?: string
}

export function KatanaConnectDialog({
  open,
  onOpenChange,
  onConnected,
  overlayClassName,
  contentClassName
}: KatanaConnectDialogProps): React.JSX.Element {
  const settings = useAppStore((s) => s.settings)
  const connectKatana = useAppStore((s) => s.connectKatana)
  const mountedRef = useMountedRef()
  const baseUrlInputId = useId()
  const tokenInputId = useId()
  const errorId = useId()
  const [baseUrlDraft, setBaseUrlDraft] = useState('')
  const [tokenDraft, setTokenDraft] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectError, setConnectError] = useState<string | null>(null)

  const runtimeTarget = useMemo(() => getActiveRuntimeTarget(settings), [settings])
  const canSubmit = baseUrlDraft.trim().length > 0 && tokenDraft.trim().length > 0 && !connecting

  const handleOpenChange = (nextOpen: boolean): void => {
    if (connecting) {
      return
    }
    if (!nextOpen) {
      setConnectError(null)
    }
    onOpenChange(nextOpen)
  }

  const handleConnect = async (): Promise<void> => {
    if (!canSubmit) {
      return
    }
    setConnecting(true)
    setConnectError(null)
    try {
      const result = await connectKatana({
        baseUrl: baseUrlDraft.trim(),
        token: tokenDraft.trim()
      })
      if (!mountedRef.current) {
        return
      }
      if (result.ok) {
        setBaseUrlDraft('')
        setTokenDraft('')
        onOpenChange(false)
        onConnected?.()
        return
      }
      setConnectError(result.error)
    } catch (error) {
      if (mountedRef.current) {
        setConnectError(error instanceof Error ? error.message : 'Connection failed')
      }
    } finally {
      if (mountedRef.current) {
        setConnecting(false)
      }
    }
  }

  const storageCopy =
    runtimeTarget.kind === 'environment'
      ? translate(
          'auto.components.katana.connect.dialog.storageRemote',
          'This token is stored by the active remote runtime.'
        )
      : translate(
          'auto.components.katana.connect.dialog.storageLocal',
          'Local runtime tokens are stored on this device using Electron encrypted storage when available.'
        )

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        overlayClassName={overlayClassName}
        className={cn('sm:max-w-lg', contentClassName)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && canSubmit) {
            event.preventDefault()
            void handleConnect()
          }
        }}
      >
        <DialogHeader className="gap-3">
          <DialogTitle className="leading-tight">
            {translate('auto.components.katana.connect.dialog.title', 'Connect Katana')}
          </DialogTitle>
          <DialogDescription>
            {translate(
              'auto.components.katana.connect.dialog.description',
              'Point Orca at your Katana MCP endpoint and paste a personal access token. Reconnecting replaces the stored token.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor={baseUrlInputId} className="text-xs">
              {translate('auto.components.katana.connect.dialog.baseUrlLabel', 'MCP endpoint')}
            </Label>
            <Input
              id={baseUrlInputId}
              autoFocus
              placeholder={translate(
                'auto.components.katana.connect.dialog.baseUrlPlaceholder',
                'https://katana.example.com/mcp'
              )}
              value={baseUrlDraft}
              onChange={(event) => setBaseUrlDraft(event.target.value)}
              disabled={connecting}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={tokenInputId} className="text-xs">
              {translate(
                'auto.components.katana.connect.dialog.tokenLabel',
                'Personal access token'
              )}
            </Label>
            <Input
              id={tokenInputId}
              type="password"
              placeholder={translate(
                'auto.components.katana.connect.dialog.tokenPlaceholder',
                'ktn_mcp_...'
              )}
              value={tokenDraft}
              onChange={(event) => setTokenDraft(event.target.value)}
              disabled={connecting}
              aria-invalid={connectError !== null}
              aria-describedby={connectError ? errorId : undefined}
            />
          </div>
          {connectError ? (
            <p id={errorId} className="text-xs text-destructive">
              {connectError}
            </p>
          ) : null}
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
            <Lock className="size-3 shrink-0" />
            {storageCopy}
          </p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={connecting}>
            {translate('auto.components.katana.connect.dialog.cancel', 'Cancel')}
          </Button>
          <Button onClick={() => void handleConnect()} disabled={!canSubmit}>
            {connecting ? (
              <>
                <LoaderCircle className="size-4 animate-spin" />
                {translate('auto.components.katana.connect.dialog.verifying', 'Verifying...')}
              </>
            ) : (
              translate('auto.components.katana.connect.dialog.connect', 'Connect')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
