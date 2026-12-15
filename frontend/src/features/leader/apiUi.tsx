/** Potongan UI untuk tab Leader yang sudah memakai data asli (API). */
import ColorDot from '../../components/ui/ColorDot'
import { colorHex } from '../../store/packingStore'
import { lineName, type Item } from './apiTypes'

/** Label line, contoh "LINE 01". */
export const LinePill = ({ u }: { u: string }) => <span className="pill bg-pri2 text-ink">{lineName(u)}</span>

/** PO + WS (2 baris). */
export const PoWs = ({ r }: { r: Item }) => (
  <>
    <b className="block whitespace-nowrap">{r.po || '-'}</b>
    <small className="block whitespace-nowrap text-mute">WS {r.ws || '-'}</small>
  </>
)

/** Color + style (2 baris). */
export const ColorStyle = ({ r }: { r: Item }) => (
  <>
    <span className="flex items-center gap-1.5 font-semibold whitespace-nowrap">
      <ColorDot color={colorHex(r.color)} size={8} /> {r.color || '-'}
    </span>
    <small className="block whitespace-nowrap text-mute">{r.style}</small>
  </>
)

/** PO + WS + color + style dalam 1 sel. */
export const ItemBlock = ({ r }: { r: Item }) => (
  <>
    <span className="block whitespace-nowrap">
      <b>{r.po || '-'}</b> <small className="text-mute">WS {r.ws || '-'}</small>
    </span>
    <small className="flex items-center gap-1 whitespace-nowrap text-ink2">
      <ColorDot color={colorHex(r.color)} size={7} /> {r.color || '-'} · <span className="text-mute">{r.style}</span>
    </small>
  </>
)
