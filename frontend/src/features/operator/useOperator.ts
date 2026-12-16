import { useState } from 'react'
import { api, ApiError } from '../../lib/api'
import { playSound } from '../../lib/sound'
import { addScan, cfull, ctot, linePLs, PLM, WSM } from '../../store/packingStore'
import type { Carton } from '../../types/packing'
import { notifyChange, useStoreVersion } from '../../store/version'
import type { PopupData } from '../../hooks/usePopup'
import { autoPick, setWs, wsNames } from './selectors'

/** Mode scan untuk PO yang barcode-nya dipakai beberapa WS: 'set' = semua WS sekaligus, atau id WS = hanya WS itu. */
export type ScanMode = string
export type CartonFilter = 'open' | 'full' | 'all'
export type FlashState = { sis: number[]; kind: 'flash' | 'shake'; n: number }

type Options = {
  line: string
  userName: string
  showPopup: (d: PopupData) => void
  /** Dipanggil saat karton yang sudah full diklik (buka detail). */
  onOpenFullCarton: (pl: string, i: number) => void
}

/** State & aksi layar operator (pilih PO, pilih karton, scan barcode -> disimpan ke packingline_input). */
export function useOperator({ line, userName, showPopup: popup, onOpenFullCarton }: Options) {
  useStoreVersion() // render ulang saat data berubah

  // setiap notifikasi scan disertai bunyi: berhasil / karton full / gagal
  const showPopup = (d: PopupData) => {
    playSound(d.kind)
    popup(d)
  }

  const [pl, setPl] = useState(() => linePLs(line)[0]) // PO pertama di line ini
  const [ciSel, setCiSel] = useState<number | null>(null)
  const [filter, setFilter] = useState<CartonFilter>('open')
  const [cartonQuery, setCartonQuery] = useState('')
  const [flash, setFlash] = useState<FlashState | null>(null)
  const [modeSel, setMode] = useState<ScanMode>('set')

  const p = PLM[pl]
  // karton aktif: pilihan user, kalau sudah full/tidak ada pilih otomatis
  const ci = ciSel != null && !cfull(p.c[ciSel]) ? ciSel : autoPick(line, p)
  // WS yang barcode-nya sama (TOP & BOTTOM dll): tampilkan pilihan mode; selain itu mode selalu 'set'
  const modeWs = setWs(p)
  const mode: ScanMode = modeWs.includes(modeSel) ? modeSel : 'set'
  const names = wsNames(modeWs)

  const doFlash = (sis: number[], kind: FlashState['kind']) => setFlash((f) => ({ sis, kind, n: (f?.n ?? 0) + 1 }))

  function pickPo(id: string) {
    setPl(id)
    setMode('set')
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

  /**
   * Dipanggil setelah scan cocok: +1 pcs ke tiap slot `sis` pada karton `cIdx` di packing list `plId`, disimpan ke server.
   * Satu barcode bisa ada di beberapa slot karton yang sama (mis. TOP & BOTTOM satu set): semua slot yang belum
   * full diisi +1 sekaligus. Slot yang gagal (saldo habis dll) dilewati, yang lain tetap masuk.
   */
  async function tapSlots(plId: string, cIdx: number, sis: number[]) {
    const c = PLM[plId].c[cIdx]
    const nameOf = (si: number) => {
      const y = c.slots[si]
      const x = WSM[y.w]
      return { x, y, item: `${x.color} ${y.s}` }
    }
    // saldo WIP & isi karton dicek ulang oleh server (data terbaru); tiap slot diproses terpisah
    const results = await Promise.all(
      sis.map(async (si) => {
        const { y } = nameOf(si)
        if (y.f >= y.t) return { si, err: `Sudah full (${y.t} pcs)` }
        if (y.id == null) return { si, err: 'Baris packing list tidak dikenal, muat ulang halaman' }
        try {
          const res = await api<{ id: number; at: number; filled: number; saldo: number }>('/operator/input', {
            method: 'POST',
            body: { packing_list_id: y.id, barcode: y.barcode ?? '' },
          })
          return { si, res }
        } catch (e) {
          return { si, err: e instanceof Error ? e.message : 'Coba lagi' }
        }
      }),
    )
    const ok = results.filter((r) => r.res)
    const bad = results.filter((r) => !r.res)
    for (const r of ok) addScan(line, plId, cIdx, r.si, r.res!.id, r.res!.at, userName, r.res!.filled)
    if (ok.length) notifyChange()

    const multi = sis.length > 1
    // nama item: kalau lebih dari satu slot (color & size sama), bedakan dengan WS
    const label = (si: number) => {
      const { x, item } = nameOf(si)
      return multi ? `WS ${x.ws}` : item
    }
    const skipped = bad.map((r) => `${label(r.si)}: ${r.err}`).join(' · ')

    if (!ok.length) {
      const { item } = nameOf(sis[0])
      showPopup({ kind: 'bad', title: `Gagal input ${item}`, sub: multi ? skipped : bad[0].err })
      return doFlash(sis, 'shake')
    }
    if (cfull(c)) {
      showPopup({ kind: 'done', title: `Karton #${c.n} FULL`, sub: `${ctot(c)} pcs · tutup & label karton. Karton berikutnya otomatis aktif.`, qty: '✓' })
      setCiSel(null)
    } else if (!multi) {
      const { x, y, item } = nameOf(ok[0].si)
      showPopup({ kind: 'ok', title: `+1 · ${item}`, sub: `Karton #${c.n} · WS ${x.ws} · WIP sisa ${ok[0].res!.saldo}`, qty: `${y.f}/${y.t}`, qtySub: item })
    } else {
      const { item } = nameOf(ok[0].si)
      const filled = ok
        .map((r) => {
          const { y } = nameOf(r.si)
          return `${label(r.si)} ${y.f}/${y.t}`
        })
        .join(' · ')
      showPopup({
        kind: 'ok',
        title: `+1 ke ${ok.length} item · ${item}`,
        sub: `Karton #${c.n} · ${filled}` + (skipped ? ` · tidak terisi: ${skipped}` : ''),
        qty: `+${ok.length}`,
        qtySub: 'pcs',
      })
    }
    doFlash(ok.map((r) => r.si), 'flash')
  }

  /**
   * Mode 1 set: +1 ke SEMUA slot `sis` sekaligus lewat satu permintaan. Server menyimpan semuanya dalam satu
   * transaksi; kalau salah satu full / saldo habis, tidak ada yang tersimpan.
   */
  async function tapSet(plId: string, cIdx: number, sis: number[], barcode: string) {
    const c = PLM[plId].c[cIdx]
    const nm = wsNames(setWs(PLM[plId]))
    const label = (si: number) => nm[c.slots[si].w]?.short ?? `WS ${WSM[c.slots[si].w].ws}`
    const y0 = c.slots[sis[0]]
    const item = `${WSM[y0.w].color} ${y0.s}`
    const setName = sis.map(label).join(' + ')
    if (sis.some((si) => c.slots[si].id == null)) {
      showPopup({ kind: 'bad', title: 'Baris packing list tidak dikenal', sub: 'Muat ulang halaman lalu coba lagi.' })
      return doFlash(sis, 'shake')
    }
    let res: { items: { id: number; at: number; filled: number; saldo: number }[] }
    try {
      res = await api('/operator/input-set', { method: 'POST', body: { packing_list_ids: sis.map((si) => c.slots[si].id), barcode } })
    } catch (e) {
      const idx = e instanceof ApiError ? (e.data as { index?: number } | null)?.index : undefined
      const bad = idx != null && idx >= 0 && idx < sis.length ? sis[idx] : null
      showPopup({
        kind: 'bad',
        title: bad != null ? `1 set gagal · ${label(bad)} ${item}` : `1 set gagal · ${item}`,
        sub: `${e instanceof Error ? e.message : 'Coba lagi'} Tidak ada yang tersimpan (1 set = ${setName}).`,
      })
      return doFlash(bad != null ? [bad] : sis, 'shake')
    }
    sis.forEach((si, k) => {
      const r = res.items[k]
      addScan(line, plId, cIdx, si, r.id, r.at, userName, r.filled)
    })
    notifyChange()
    if (cfull(c)) {
      showPopup({ kind: 'done', title: `Karton #${c.n} FULL`, sub: `${ctot(c)} pcs · tutup & label karton. Karton berikutnya otomatis aktif.`, qty: '✓' })
      setCiSel(null)
    } else {
      const filled = sis.map((si) => `${label(si)} ${c.slots[si].f}/${c.slots[si].t}`).join(' · ')
      showPopup({ kind: 'ok', title: `+1 set · ${setName} · ${item}`, sub: `Karton #${c.n} · ${filled}`, qty: `+${sis.length}`, qtySub: 'pcs' })
    }
    doFlash(sis, 'flash')
  }

  /**
   * Barcode dicocokkan langsung dengan barcode tiap slot karton (kolom barcode packing list):
   * 1. karton aktif -> langsung +1 sesuai mode (1 set = semua WS ber-barcode sama; "Hanya WS" = WS itu saja);
   * 2. ada di karton lain PO ini -> beri tahu karton mana yang masih butuh;
   * 3. ada di PO lain line ini -> pindah ke PO itu lalu +1.
   */
  function scanBarcode(raw: string) {
    const v = raw.trim()
    if (!v) return
    const has = (k: Carton) => k.slots.some((y) => y.barcode === v)
    /**
     * Slot karton `k` yang diisi oleh scan ini.
     * - mode WS (only): slot WS itu yang belum full
     * - mode set: SEMUA slot ber-barcode ini, dan semuanya harus belum full (kalau tidak, kosong)
     */
    const pick = (k: Carton, only: string | null) => {
      const m = k.slots.flatMap((y, i) => (y.barcode === v && (!only || y.w === only) ? [i] : []))
      const open = m.filter((i) => k.slots[i].f < k.slots[i].t)
      return only ? open : open.length === m.length ? m : []
    }
    const submit = (plId: string, cIdx: number, sis: number[], only: string | null) =>
      void (!only && sis.length > 1 ? tapSet(plId, cIdx, sis, v) : tapSlots(plId, cIdx, sis))
    const only = mode === 'set' ? null : mode

    // 1. karton aktif
    const cur = ci != null ? p.c[ci] : null
    const sis = cur ? pick(cur, only) : []
    if (cur && sis.length) return submit(pl, ci!, sis, only)

    // 2. barcode milik PO ini tapi karton aktif tidak bisa menerima
    if (p.c.some(has)) {
      const y = p.c.flatMap((k) => k.slots).find((x) => x.barcode === v)!
      const item = `${WSM[y.w].color} ${y.s}` + (only ? ` (${names[only]?.short ?? ''})` : '')
      // mode set: karton aktif punya item ini tapi salah satu WS sudah full
      const fullIn = cur && !only ? cur.slots.filter((x) => x.barcode === v && x.f >= x.t) : []
      if (cur && fullIn.length) {
        const fullNames = fullIn.map((x) => names[x.w]?.short ?? `WS ${WSM[x.w].ws}`).join(', ')
        return showPopup({
          kind: 'bad',
          title: `1 set tidak bisa · ${fullNames} sudah full di karton #${cur.n}`,
          sub: 'Ganti mode di kotak scan ke WS yang masih kurang, atau pilih karton lain.',
        })
      }
      const butuh = p.c
        .filter((k) => pick(k, only).length)
        .map((k) => '#' + k.n)
        .slice(0, 5)
        .join(', ')
      return showPopup({
        kind: 'bad',
        title: `Karton #${cur ? cur.n : '-'} tidak butuh ${item}`,
        sub: butuh ? `Karton yang masih butuh: ${butuh}` : 'Semua karton sudah terpenuhi untuk item ini.',
      })
    }

    // 3. barcode milik PO lain di line ini -> pindah PO (mode kembali ke 1 set)
    const other = linePLs(line).find((id) => id !== pl && PLM[id].c.some(has))
    if (!other) {
      return showPopup({ kind: 'bad', title: 'Barcode tidak dikenal', sub: `"${v}" tidak ada di packing list PO line ini.` })
    }
    const p2 = PLM[other]
    const auto = autoPick(line, p2)
    const cIdx = auto != null && pick(p2.c[auto], null).length ? auto : p2.c.findIndex((k) => pick(k, null).length > 0)
    setPl(other)
    setMode('set')
    setFilter('open')
    setCartonQuery('')
    if (cIdx < 0) {
      setCiSel(null)
      return showPopup({ kind: 'bad', title: `PO ${p2.po}: item ini sudah terpenuhi`, sub: 'Semua karton sudah terpenuhi untuk barcode ini.' })
    }
    setCiSel(cIdx)
    submit(other, cIdx, pick(p2.c[cIdx], null), null)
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
    mode,
    modeWs,
    names,
    setMode,
  }
}

export type OperatorState = ReturnType<typeof useOperator>
