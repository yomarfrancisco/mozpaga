import { DeskMark } from '@/components/icons/DeskMark'

/** @deprecated Prefer DeskMark — kept as a thin alias for older imports. */
export function DeskLampIcon({
  className,
  size = 32,
}: {
  className?: string
  size?: number
}) {
  return <DeskMark size={size} className={className} motion="idle" />
}
