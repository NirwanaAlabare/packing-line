import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Modal from '../../components/ui/Modal'
import { cn } from '../../lib/format'
import { closeGuide, endTour, markTourSeen, setStep, startTour, useGuideState } from './guideStore'
import { GuideCtx, type GuideDef } from './context'
import { IS_TOUCH } from '../../lib/device'

/** Elemen data-guide="key" yang sedang tampil (bukan yang tersembunyi di breakpoint lain). */
const findTarget = (key: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-guide="${key}"]`)].find((el) => el.getClientRects().length > 0) ?? null

/**
 * Modal panduan + tur sorot untuk halaman yang sedang dibuka.
 * Dipasang sekali di layout; dibuka lewat tombol Panduan (openGuide) atau tur otomatis (startTour).
 */
export default function GuideHost({ def, username }: { def: GuideDef; username: string }) {
  const st = useGuideState()

  const spot = useCallback(
    (key: string) => {
      const i = def.steps.findIndex((s) => s.key === key)
      startTour(Math.max(0, i))
    },
    [def],
  )

  const first = st.first
  const onEnd = useCallback(
    (sec: string) => {
      // tur otomatis pertama: tandai sudah dilihat, lalu buka panduan dari atas
      if (first) markTourSeen(def.page, username)
      endTour(first ? null : sec)
    },
    [first, def.page, username],
  )

  return (
    <>
      {st.open && <GuideModal def={def} section={st.section} spot={spot} />}
      {st.step >= 0 && st.step < def.steps.length && <Spotlight def={def} step={st.step} onEnd={onEnd} />}
    </>
  )
}

function GuideModal({ def, section, spot }: { def: GuideDef; section: string | null; spot: (key: string) => void }) {
  const body = useRef<HTMLDivElement>(null)

  const goSection = useCallback((id: string, smooth = true) => {
    body.current?.querySelector(`#g-${id}`)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
  }, [])

  // dibuka dari tur: langsung ke bagian langkah terakhir yang dilihat
  useEffect(() => {
    if (section) goSection(section, false)
  }, [section, goSection])

  return (
    <GuideCtx.Provider value={{ goSection, spot }}>
      <Modal title={`Panduan · ${def.title}`} subtitle="Klik nomor di peta untuk penjelasan, atau Tunjukkan di halaman untuk melihat langsung." width={900} onClose={closeGuide}>
        <div ref={body} className="text-[13px] text-ink">
          {/* navigasi bab, tetap di atas saat di-scroll */}
          <nav className="sticky -top-3 z-10 -mx-3 -mt-3 flex flex-wrap gap-1.5 border-b border-line bg-white px-3 py-2.5 sm:-mx-4 sm:px-4">
            {def.sections.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goSection(s.id)}
                className="rounded-full border border-line bg-soft px-2.5 py-[3px] text-[11.5px] font-semibold text-pri hover:border-pri hover:bg-pri hover:text-white"
              >
                {s.label}
              </button>
            ))}
          </nav>

          {def.sections.map((s, i) => (
            <section key={s.id} id={`g-${s.id}`} className="scroll-mt-12 pt-4">
              <h3 className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-l-4 border-pri pl-2 text-[13.5px] font-bold text-ink">
                <span>{s.label}</span>
                {i === 0 ? (
                  <button type="button" className="btn btn-sm btn-pri rounded-full!" onClick={() => startTour(0)}>
                    ▶ Mulai tur
                  </button>
                ) : (
                  s.spot && (
                    <button
                      type="button"
                      className="rounded-full border border-pri px-2.5 py-[2px] text-[11px] font-semibold text-pri hover:bg-pri hover:text-white"
                      onClick={() => spot(s.spot!)}
                    >
                      ◎ Tunjukkan di halaman
                    </button>
                  )
                )}
              </h3>
              {s.body}
            </section>
          ))}
        </div>
      </Modal>
    </GuideCtx.Provider>
  )
}

/** arah terakhir (1 maju / -1 mundur): kalau target tidak tampil, langkah dilewati ke arah ini */
let lastDir = 1

function Spotlight({ def, step, onEnd }: { def: GuideDef; step: number; onEnd: (sec: string) => void }) {
  const s = def.steps[step]
  const n = def.steps.length
  const [rect, setRect] = useState<DOMRect | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const [cardH, setCardH] = useState(0)

  const go = useCallback(
    (i: number) => {
      if (i < 0) return
      if (i >= n) return onEnd(s.sec)
      lastDir = i > step ? 1 : -1
      setRect(null)
      setStep(i)
    },
    [n, onEnd, s.sec, step],
  )

  // cari target, scroll ke tengah layar, tunggu scroll berhenti, lalu sorot
  useEffect(() => {
    const el = findTarget(s.key)
    if (!el) {
      const j = step + lastDir
      if (j >= 0 && j < n) setStep(j)
      else onEnd(s.sec)
      return
    }
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
    let raf = 0
    let last = -1
    let still = 0
    const t0 = performance.now()
    const wait = () => {
      const top = el.getBoundingClientRect().top
      still = Math.abs(top - last) < 0.5 ? still + 1 : 0
      last = top
      if (still >= 6 || performance.now() - t0 > 1500) setRect(el.getBoundingClientRect())
      else raf = requestAnimationFrame(wait)
    }
    raf = requestAnimationFrame(wait)
    // ukuran layar berubah / di-scroll: ikuti posisi elemen
    const follow = () => setRect(el.getBoundingClientRect())
    addEventListener('resize', follow)
    addEventListener('scroll', follow, true)
    return () => {
      cancelAnimationFrame(raf)
      removeEventListener('resize', follow)
      removeEventListener('scroll', follow, true)
    }
  }, [s.key, s.sec, step, n, onEnd])

  // keyboard: ← → pindah langkah, Esc kembali ke panduan
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onEnd(s.sec)
      else if (e.key === 'ArrowRight') go(step + 1)
      else if (e.key === 'ArrowLeft') go(step - 1)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [go, onEnd, s.sec, step])

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight)
  }, [rect, step])

  const pad = 6
  const vw = window.innerWidth
  const vh = window.innerHeight
  const cardW = Math.min(330, vw - 16)
  const below = rect ? rect.bottom + 14 + cardH < vh : true
  const cardTop = !rect ? vh / 2 - cardH / 2 : below ? rect.bottom + 14 : Math.max(8, rect.top - cardH - 14)
  const cardLeft = !rect ? (vw - cardW) / 2 : Math.max(8, Math.min(vw - cardW - 8, rect.left))

  return (
    <div data-modal>
      {/* area gelap: klik = kembali ke panduan */}
      <div className="fixed inset-0 z-[60] cursor-pointer" style={{ background: rect ? undefined : 'rgba(30,37,52,.55)' }} onClick={() => onEnd(s.sec)} />
      {rect && (
        <div
          className="pointer-events-none fixed z-[61] animate-pulse-ring rounded-[14px] outline-[3px] outline-offset-[3px] outline-pri outline-solid"
          style={{
            left: rect.left - pad,
            top: rect.top - pad,
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            boxShadow: '0 0 0 9999px rgba(30,37,52,.55)',
          }}
        />
      )}
      <div
        ref={card}
        className="fixed z-[62] rounded-xl bg-white px-3 py-2.5 text-[13px] text-ink shadow-[0_10px_30px_rgba(20,30,50,.3)]"
        style={{ width: cardW, top: cardTop, left: cardLeft }}
      >
        <div className="mb-1 flex items-center justify-between text-[10.5px] font-bold tracking-[.05em] text-pri uppercase">
          <span>
            Langkah {step + 1} dari {n}
          </span>
          <span className="flex gap-1">
            {def.steps.map((_, k) => (
              <i key={k} className={cn('h-[7px] rounded-full', k === step ? 'w-4 bg-pri' : 'w-[7px]', k < step ? 'bg-pri3' : k > step && 'bg-line')} />
            ))}
          </span>
        </div>
        <b className="block">{s.label}</b>
        <span className="mt-0.5 block text-[12.5px] leading-relaxed text-ink2">{s.desc}</span>
        <div className="mt-2.5 flex justify-between gap-2">
          <button type="button" className="btn btn-sm" disabled={step === 0} onClick={() => go(step - 1)}>
            ‹ Sebelumnya
          </button>
          <button type="button" className="btn btn-sm btn-pri" onClick={() => go(step + 1)}>
            {step === n - 1 ? 'Selesai ✓' : 'Berikutnya ›'}
          </button>
        </div>
        <small className="mt-2 block border-t border-line pt-1.5 text-[11px] text-mute">
          {IS_TOUCH ? 'Sentuh area gelap untuk kembali ke panduan' : '← → pindah langkah · Esc atau klik area gelap untuk kembali ke panduan'}
        </small>
      </div>
    </div>
  )
}
