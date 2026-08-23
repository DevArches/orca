import { Sword } from 'lucide-react'

// Why: Katana is an internal tool with no public brand mark, so a lucide glyph
// stands in; the wrapper keeps the call sites identical to the other provider
// icons and gives one place to swap a real mark in later.
export function KatanaIcon({ className }: { className?: string }): React.JSX.Element {
  return <Sword className={className} aria-hidden />
}
