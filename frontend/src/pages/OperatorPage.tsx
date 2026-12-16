import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { CartonGridSkeleton, Skeleton } from '../components/ui/Loading'
import Popup from '../components/ui/Popup'
import { usePopup } from '../hooks/usePopup'
import ActiveCarton from '../features/operator/components/ActiveCarton'
import CartonGrid from '../features/operator/components/CartonGrid'
import PoList from '../features/operator/components/PoList'
import ScanBox from '../features/operator/components/ScanBox'
import ScanModeBar from '../features/operator/components/ScanModeBar'
import StatCards, { type StatKey } from '../features/operator/components/StatCards'
import CartonDetailModal from '../features/operator/modals/CartonDetailModal'
import InputTodayModal from '../features/operator/modals/InputTodayModal'
import ProgressModal from '../features/operator/modals/ProgressModal'
import WipDetailModal from '../features/operator/modals/WipDetailModal'
import WipModal from '../features/operator/modals/WipModal'
import { useOperator } from '../features/operator/useOperator'
import { lineOfUser } from '../features/operator/line'
import { useAuth } from '../features/auth/AuthContext'
import { useBoard } from '../features/operator/useBoard'
import { linePLs } from '../store/packingStore'
import { useStoreVersion } from '../store/version'
import { IS_TABLET, IS_TOUCH } from '../lib/device'
import { useAutoTour } from '../features/guide/useAutoTour'

type ModalState =
  | { kind: 'input' }
  | { kind: 'wip' }
  | { kind: 'wipDetail'; w: string }
  | { kind: 'progress' }
  | { kind: 'carton'; pl: string; i: number }
  | null

/** Memuat layar operator: lingkaran berputar + kerangka daftar PO, kartu ringkas, kotak scan, karton. */
function OperatorSkeleton({ line }: { line: string }) {
  return (
    <div className="flex flex-col gap-2 md:grid md:h-full md:grid-cols-[236px_minmax(0,1fr)] md:grid-rows-1 md:gap-2.5">
      <aside className="card flex flex-col gap-2 p-2.5">
        <Skeleton className="h-4 w-24" />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1.5 rounded-xl border border-line p-2.5">
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-2.5 w-1/2" />
            <Skeleton className="h-1.5 w-full" />
          </div>
        ))}
      </aside>
      <section className="flex flex-col gap-2 md:min-h-0 md:overflow-y-auto [scrollbar-width:thin]">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="card flex flex-col gap-1.5 p-3">
              <Skeleton className="h-2.5 w-16" />
              <Skeleton className="h-6 w-12" />
            </div>
          ))}
        </div>
        <div className="card p-2.5">
          <Skeleton className="h-10 w-full rounded-xl!" />
        </div>
        <div className="card flex-1 p-3">
          <CartonGridSkeleton n={20} text={`Memuat PO & saldo WIP ${line}…`} />
        </div>
      </section>
    </div>
  )
}

/** Pesan kalau layar operator tidak bisa ditampilkan. */
function Notice({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="card grid place-items-center p-10 text-center">
      <div>
        <b className="block text-base">{title}</b>
        <p className="mt-1 text-[12.5px] text-mute">{sub}</p>
      </div>
    </div>
  )
}

/** Line operator diambil dari akun login (contoh nama "LINE 01" -> LINE 01). */
export default function OperatorPage() {
  const { user } = useAuth()
  const line = user ? lineOfUser(user) : null

  if (!user || !line) {
    return <Notice title="Line belum dikenali" sub={`Nama/username akun "${user?.name ?? '-'}" tidak mengandung nomor line (contoh: LINE 01).`} />
  }
  // key: kalau line berubah, state layar dimulai ulang
  return <OperatorBoard key={line} line={line} userName={user.name} username={user.username} />
}

/** Ambil data dari backend dulu, baru tampilkan layar operator. */
function OperatorBoard({ line, userName, username }: { line: string; userName: string; username: string }) {
  const { loaded, error, reload } = useBoard(line, username)
  useStoreVersion()

  if (!loaded) {
    return error ? (
      <div className="card grid place-items-center p-10 text-center">
        <div>
          <b className="block text-base text-bad">Gagal memuat data</b>
          <p className="mt-1 text-[12.5px] text-mute">{error}</p>
          <button type="button" className="btn btn-sm mt-3" onClick={reload}>
            Coba lagi
          </button>
        </div>
      </div>
    ) : (
      <OperatorSkeleton line={line} />
    )
  }
  if (!linePLs(line).length) {
    return <Notice title="Belum ada saldo WIP" sub={`Belum ada output packing yang belum diinput untuk ${line}. Data diperbarui otomatis tiap 10 detik.`} />
  }
  return <OperatorDesk line={line} userName={userName} username={username} />
}

function OperatorDesk({ line: LINE, userName, username }: { line: string; userName: string; username: string }) {
  useAutoTour('operator', username)
  const [modal, setModal] = useState<ModalState>(null)
  const popup = usePopup()
  const scanRef = useRef<HTMLInputElement>(null)

  // HP tidak fokus otomatis (keyboard layar akan terus muncul). Tablet tetap fokus untuk alat scanner,
  // keyboard layarnya disembunyikan di ScanBox (inputMode="none").
  const focusScan = useCallback(() => {
    // jangan rebut fokus saat panduan / modal lain sedang terbuka
    if ((!IS_TOUCH || IS_TABLET) && !document.querySelector("[data-modal]")) scanRef.current?.focus({ preventScroll: true })
  }, [])
  const closeModal = useCallback(() => {
    setModal(null)
    setTimeout(focusScan, 0)
  }, [focusScan])

  const op = useOperator({
    line: LINE,
    userName,
    showPopup: popup.show,
    onOpenFullCarton: (pl, i) => setModal({ kind: 'carton', pl, i }),
  })

  // Klik di mana saja (selain input/select/modal) -> fokus balik ke kotak scan
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement
      if (!modal && !t.closest('input,select,[data-modal]')) setTimeout(focusScan, 0)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [modal, focusScan])

  const openStat = (k: StatKey) => setModal({ kind: k })

  return (
    <div
      className="flex flex-col gap-2 md:grid md:h-full md:grid-cols-[236px_minmax(0,1fr)] md:grid-rows-1 md:gap-2.5"
      style={{ '--c': op.p.dot, '--cs': op.p.dot + '24' } as CSSProperties}
    >
      <PoList line={LINE} selected={op.pl} onPick={op.pickPo} />

      <section className="flex flex-col gap-2 md:min-h-0 md:overflow-y-auto [scrollbar-width:thin]">
        <StatCards line={LINE} pl={op.pl} onOpen={openStat} />
        <ScanBox inputRef={scanRef} onScan={op.scanBarcode} extra={<ScanModeBar op={op} />} />
        <CartonGrid op={op} />
        <ActiveCarton op={op} />
      </section>

      <Popup data={popup.data} open={popup.open} />

      {modal?.kind === 'input' && (
        <InputTodayModal line={LINE} onClose={closeModal} onOpenCarton={(pl, i) => setModal({ kind: 'carton', pl, i })} />
      )}
      {modal?.kind === 'wip' && <WipModal line={LINE} onClose={closeModal} onDetail={(w) => setModal({ kind: 'wipDetail', w })} />}
      {modal?.kind === 'wipDetail' && (
        <WipDetailModal line={LINE} w={modal.w} onClose={closeModal} onBack={() => setModal({ kind: 'wip' })} />
      )}
      {modal?.kind === 'progress' && (
        <ProgressModal
          line={LINE}
          pl={op.pl}
          onClose={closeModal}
          onPick={(pl) => {
            op.pickPo(pl)
            closeModal()
          }}
        />
      )}
      {modal?.kind === 'carton' && <CartonDetailModal pl={modal.pl} i={modal.i} onClose={closeModal} />}
    </div>
  )
}
