import { useEffect, useState } from 'react'
import type { PopupData, PopupKind } from '../../hooks/usePopup'
import { cn } from '../../lib/format'

const STYLE: Record<PopupKind, { box: string; icon: string; title: string; mark: string }> = {
  ok: { box: 'border-[#bfe5d8] bg-[#f3fbf8]', icon: 'bg-ok', title: 'text-[#22785f]', mark: '✓' },
  bad: { box: 'border-[#f2c7cc] bg-[#fff6f7]', icon: 'bg-bad', title: 'text-[#b84652]', mark: '!' },
  done: { box: 'border-pri3 bg-[#f6f7ff]', icon: 'bg-pri', title: 'text-pri', mark: '★' },
}

/**
 * Jarak atas area yang terlihat. Saat keyboard tablet muncul, Chrome menggeser tampilan ke bawah,
 * sehingga posisi fixed top-0 bisa berada di luar layar -> popup ikut digeser supaya tetap terlihat.
 */
function useVisibleTop() {
  const [top, setTop] = useState(() => window.visualViewport?.offsetTop ?? 0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const on = () => setTop(vv.offsetTop)
    vv.addEventListener('resize', on)
    vv.addEventListener('scroll', on)
    return () => {
      vv.removeEventListener('resize', on)
      vv.removeEventListener('scroll', on)
    }
  }, [])
  return top
}

export default function Popup({ data, open }: { data: PopupData | null; open: boolean }) {
  const vTop = useVisibleTop()
  if (!data) return null
  const s = STYLE[data.kind]
  return (
    <div
      className={cn(
        'pointer-events-none fixed left-1/2 z-[70] flex w-[min(500px,calc(100vw-16px))] -translate-x-1/2 items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2.5 sm:gap-3.5 sm:px-4 sm:py-3',
        'shadow-[0_14px_40px_rgba(30,40,70,.22)] transition-transform duration-300 ease-[cubic-bezier(.2,.9,.3,1.15)]',
        open ? 'translate-y-0' : '-translate-y-[150%]',
        s.box,
      )}
      style={{ top: vTop + 10 }}
    >
      <span className={cn('grid h-[46px] w-[46px] shrink-0 place-items-center rounded-[14px] text-[22px] font-extrabold text-white', s.icon)}>
        {s.mark}
      </span>
      <div className="min-w-0">
        <b className={cn('block text-base', s.title)}>{data.title}</b>
        <small className="mt-0.5 block text-[12.5px] text-ink2">{data.sub}</small>
      </div>
      {data.qty != null && (
        <div className="ml-auto shrink-0 text-right">
          <b className="num block text-2xl leading-none font-extrabold">{data.qty}</b>
          <small className="text-[11px] text-mute">{data.qtySub}</small>
        </div>
      )}
    </div>
  )
}
