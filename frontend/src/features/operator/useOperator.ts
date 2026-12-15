import { useState } from 'react'
import { api } from '../../lib/api'
import { addScan, cfull, ctot, linePLs, PLM, WSM } from '../../store/packingStore'
import type { Carton } from '../../types/packing'
import { notifyChange, useStoreVersion } from '../../store/version'
import type { PopupData } from '../../hooks/usePopup'
import { autoPick } from './selectors'

export type CartonFilter = 'open' | 'full' | 'all'
export type FlashState = { si: number; kind: 'flash' | 'shake'; n: number }

type Options = {
  line: string
  userName: string
  showPopup: (d: PopupData) => void
  /** Dipanggil saat karton yang sudah full diklik (buka detail). */
  onOpenFullCarton: (pl: string, i: number) => void
}

/** State & aksi layar operator (pilih PO, pilih karton, scan barcode -> disimpan ke packingline_input). */
export function useOperator({ line, userName, showPopup, onOpenFullCarton }: Options) {
  useStoreVersion() // render ulang saat data berubah

  const [pl, setPl] = useState(() => linePLs(line)[0]) // PO pertama di line ini
  const [ciSel, setCiSel] = useState<number | null>(null)
  const [filter, setFilter] = useState<CartonFilter>('open')
  const [cartonQuery, setCartonQuery] = useState('')
  const [flash, setFlash] = useState<FlashState | null>(null)

  const p = PLM[pl]
  // karton aktif: pilihan user, kalau sudah full/tidak ada pilih otomatis
  const ci = ciSel != null && !cfull(p.c[ciSel]) ? ciSel : autoPick(line, p)

  const doFlash = (si: number, kind: FlashState['kind']) => setFlash((f) => ({ si, kind, n: (f?.n ?? 0) + 1 }))

  function pickPo(id: string) {
    setPl(id)
    setCiSel(null)
    setFilter('open')
    setCartonQuery('')
  }

  function changeFilter(f: CartonFilter) {
    setFilter(f)
    setCartonQuery('')
  }

  function selectCarton(i: number) {
    if (cfull(p.c[i])) return onOpenFullCarton(pl, i)
    setCiSel(i)
  }

  function nav(open: number[], d: number) {
    const k = ci == null ? -1 : open.indexOf(ci)
    if (open[k + d] != null) setCiSel(open[k + d])
  }

  /** Dipanggil setelah scan cocok: +1 pcs ke slot `si` pada karton `cIdx` di packing list `plId`, disimpan ke server. */
  async function tapSlot(plId: string, cIdx: number, si: number) {
    const c = PLM[plId].c[cIdx]
    const y = c.slots[si]
    const x = WSM[y.w]
    if (y.f >= y.t) {
      showPopup({ kind: 'bad', title: `${x.color} ${y.s} di karton #${c.n} sudah full`, sub: `Target ${y.t} pcs. Pilih karton lain yang masih butuh.` })
      return doFlash(si, 'shake')
    }
    if (y.id == null) {
      showPopup({ kind: 'bad', title: 'Baris packing list tidak dikenal', sub: 'Muat ulang halaman lalu coba lagi.' })
      return doFlash(si, 'shake')
    }
    // saldo WIP & isi karton dicek ulang oleh server (data terbaru)
    let res: { id: number; at: number; filled: number; saldo: number }
    try {
      res = await api('/operator/input', { method: 'POST', body: { packing_list_id: y.id, barcode: y.barcode ?? '' } })
    } catch (e) {
      showPopup({ kind: 'bad', title: `Gagal input ${x.color} ${y.s}`, sub: e instanceof Error ? e.message : 'Coba lagi' })
      return doFlash(si, 'shake')
    }
    addScan(line, plId, cIdx, si, res.id, res.at, userName, res.filled)
    if (cfull(c)) {
      showPopup({ kind: 'done', title: `Karton #${c.n} FULL`, sub: `${ctot(c)} pcs · tutup & label karton. Karton berikutnya otomatis aktif.`, qty: '✓' })
      setCiSel(null)
    } else {
      showPopup({ kind: 'ok', title: `+1 · ${x.color} ${y.s}`, sub: `Karton #${c.n} · WS ${x.ws} · WIP sisa ${res.saldo}`, qty: `${y.f}/${y.t}`, qtySub: `${x.color} ${y.s}` })
    }
    notifyChange()
    doFlash(si, 'flash')
  }

  /**
   * Barcode dicocokkan langsung dengan barcode tiap slot karton (kolom barcode packing list):
   * 1. karton aktif -> langsung +1;
   * 2. ada di karton lain PO ini -> beri tahu karton mana yang masih butuh;
   * 3. ada di PO lain line ini -> pindah ke PO itu lalu +1.
   */
  function scanBarcode(raw: string) {
    const v = raw.trim()
    if (!v) return
    const has = (k: Carton) => k.slots.some((y) => y.barcode === v)
    const needs = (k: Carton) => k.slots.some((y) => y.barcode === v && y.f < y.t)

    // 1. karton aktif
    const cur = ci != null ? p.c[ci] : null
    const si = cur ? cur.slots.findIndex((y) => y.barcode === v && y.f < y.t) : -1
    if (cur && si >= 0) return void tapSlot(pl, ci!, si)

    // 2. barcode milik PO ini tapi bukan karton aktif / sudah full
    if (p.c.some(has)) {
      const y = p.c.flatMap((k) => k.slots).find((x) => x.barcode === v)!
      const item = `${WSM[y.w].color} ${y.s}`
      const butuh = p.c.filter(needs).map((k) => '#' + k.n).slice(0, 5).join(', ')
      return showPopup({
        kind: 'bad',
        title: `Karton #${cur ? cur.n : '-'} tidak butuh ${item}`,
        sub: butuh ? `Karton yang masih butuh: ${butuh}` : 'Semua karton sudah terpenuhi untuk item ini.',
      })
    }

    // 3. barcode milik PO lain di line ini -> pindah PO
    const other = linePLs(line).find((id) => id !== pl && PLM[id].c.some(has))
    if (!other) {
      return showPopup({ kind: 'bad', title: 'Barcode tidak dikenal', sub: `"${v}" tidak ada di packing list PO line ini.` })
    }
    const p2 = PLM[other]
    const auto = autoPick(line, p2)
    const cIdx = auto != null && needs(p2.c[auto]) ? auto : p2.c.findIndex(needs)
    setPl(other)
    setFilter('open')
    setCartonQuery('')
    if (cIdx < 0) {
      setCiSel(null)
      return showPopup({ kind: 'bad', title: `PO ${p2.po}: item ini sudah terpenuhi`, sub: 'Semua karton sudah terpenuhi untuk barcode ini.' })
    }
    setCiSel(cIdx)
    void tapSlot(other, cIdx, p2.c[cIdx].slots.findIndex((y) => y.barcode === v && y.f < y.t))
  }

  return {
    line,
    pl,
    p,
    ci,
    filter,
    cartonQuery,
    flash,
    pickPo,
    setFilter: changeFilter,
    setCartonQuery,
    selectCarton,
    nav,
    scanBarcode,
  }
}

export type OperatorState = ReturnType<typeof useOperator>
