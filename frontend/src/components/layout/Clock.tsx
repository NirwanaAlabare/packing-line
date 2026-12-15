import { useEffect, useState } from 'react'
import { pad } from '../../lib/format'

/** Jam + tanggal di header, contoh "10:04 / Kamis, 10 Des 2026". */
export default function Clock() {
  const [d, setD] = useState(() => new Date())

  useEffect(() => {
    const id = window.setInterval(() => setD(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const tanggal = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })

  return (
    <div className="text-right leading-tight">
      <b className="num text-sm font-bold">
        {pad(d.getHours())}:{pad(d.getMinutes())}
      </b>
      <small className="block text-[10.5px] text-mute">{tanggal}</small>
    </div>
  )
}
