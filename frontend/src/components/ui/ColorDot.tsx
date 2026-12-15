type Props = { color: string; size?: number }

/** Titik bulat warna (dipakai untuk warna WS / PO). */
export default function ColorDot({ color, size = 9 }: Props) {
  return <i className="inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: color }} />
}
