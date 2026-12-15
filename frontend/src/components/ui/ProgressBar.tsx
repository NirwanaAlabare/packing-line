type Props = {
  value: number // 0-100
  color?: string
  height?: number
  trackColor?: string
  className?: string // untuk lebar / margin saja
}

export default function ProgressBar({ value, color, height = 8, trackColor = '#edf0f5', className }: Props) {
  return (
    <div className={className} style={{ height, background: trackColor, borderRadius: 8, overflow: 'hidden' }}>
      <i
        className="block h-full rounded-lg transition-[width] duration-400"
        style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color ?? 'var(--color-pri)' }}
      />
    </div>
  )
}
