import type { TxType } from '../../types/packing'

const MAP: Record<TxType, [string, string]> = {
  rcv: ['pill-ok', 'WIP masuk'],
  scan: ['pill-pri', 'Input'],
  undo: ['pill-bad', 'Undo'],
  switch: ['pill-vio', 'Transfer WIP'],
  swpo: ['pill-sky', 'Switch PO'],
  transfer: ['pill-mute', 'Transfer'],
}

export default function TxTypeBadge({ type }: { type: TxType }) {
  const [cls, label] = MAP[type]
  return <span className={`pill ${cls} text-[10.5px]`}>{label}</span>
}
