/**
 * Data layar packing (PO, worksheet, karton, saldo WIP, transaksi).
 * Diisi dari API backend lewat `applyBoard()`, disimpan sebagai objek biasa
 * lalu komponen dirender ulang lewat `notifyChange()` (lihat ./version.ts).
 *
 * Istilah:
 *  - PackingList (PL) = 1 PO + dest  -> banyak karton
 *  - Worksheet (WS)   = WS + color di dalam PO
 *  - Slot             = isi karton per WS + size (target qty, barcode)
 */
import type { Carton, PackingList, Slot, Tx, WipCounter, Worksheet } from '../types/packing'
import { sum } from '../lib/format'
import { lineFromText } from '../features/operator/line'

/* ---------- data ---------- */
export const WSM: Record<string, Worksheet> = {}
export const PLS: PackingList[] = []
export const PLM: Record<string, PackingList> = {}
/** Saldo WIP per line -> WS -> size */
export const W: Record<string, Record<string, Record<string, WipCounter>>> = {}
/** Transaksi di layar ini (input / scan) */
export const TX: Tx[] = []

/** Barcode -> slot (PL + WS + size) untuk scan */
export const BARCODE: Record<string, { pl: string; w: string; s: string }> = {}

/* ---------- waktu ---------- */
export const now = () => Date.now()
/** Jam 00:00 hari ini */
export const todayStart = () => new Date().setHours(0, 0, 0, 0)

/* ---------- helper karton ---------- */
export const ctot = (c: Carton) => sum(c.slots, (x) => x.t)
export const csum = (c: Carton) => sum(c.slots, (x) => x.f)
export const cfull = (c: Carton) => c.slots.length > 0 && c.slots.every((x) => x.f >= x.t)
export const cws = (c: Carton) => [...new Set(c.slots.map((x) => x.w))]
/** Posisi karton di array berdasarkan nomor karton (-1 kalau tidak ada). */
export const cartonIndex = (pl: string, no: number) => PLM[pl]?.c.findIndex((c) => c.n === no) ?? -1
/** Nomor karton terbesar di PO. */
export const lastCartonNo = (p: PackingList) => (p.c.length ? p.c[p.c.length - 1].n : 0)

const slotsOf = (pl: string, w?: string | null, s?: string | null) =>
  PLM[pl].c.flatMap((c) => c.slots.filter((x) => (!w || x.w === w) && (!s || x.s === s)))
/** Qty yang sudah dipacking. */
export const packed = (pl: string, w?: string | null, s?: string | null) => sum(slotsOf(pl, w, s), (x) => x.f)
/** Qty target packing list. */
export const need = (pl: string, w?: string | null, s?: string | null) => sum(slotsOf(pl, w, s), (x) => x.t)
export const nfull = (pl: string) => PLM[pl].c.filter(cfull).length

/* ---------- saldo WIP ---------- */
const zero = (): WipCounter => ({ awal: 0, rcv: 0, inp: 0, undo: 0, out: 0, in: 0, pout: 0, pin: 0 })

export function wv(l: string, w: string, s: string): WipCounter {
  const line = W[l] || (W[l] = {})
  const ws = line[w] || (line[w] = {})
  return ws[s] || (ws[s] = zero())
}

export const sal = (l: string, w: string, s: string) => {
  if (!W[l]?.[w]) return 0
  const x = wv(l, w, s)
  return x.awal + x.rcv - x.inp + x.undo - x.out + x.in - x.pout + x.pin
}
export const salWS = (l: string, w: string) => (W[l]?.[w] ? sum(WSM[w].sz, (s) => sal(l, w, s)) : 0)
export const salPL = (l: string, pl: string) => sum(PLM[pl].ws, (w) => salWS(l, w))
export const salLine = (l: string) => sum(Object.keys(W[l] ?? {}), (w) => salWS(l, w))
/** PO yang punya WIP di line ini */
export const linePLs = (l: string) => PLS.filter((p) => p.ws.some((w) => W[l]?.[w])).map((p) => p.id)

/** Warna titik per line (di detail karton). */
const LINE_COLORS = ['#8391ee', '#6cc4ad', '#f0b762', '#ea8f9a', '#72b4e2', '#ab8fe2']
export const lineColor = (l: string) => LINE_COLORS[(parseInt(l.replace(/\D/g, '')) || 0) % LINE_COLORS.length]

/* ---------- transaksi ---------- */
/**
 * Catat 1 input yang SUDAH tersimpan di server (id & waktu dari server).
 * `filled` = jumlah terisi di baris itu menurut server (termasuk line lain).
 */
export function addScan(line: string, pl: string, ci: number, si: number, id: number, t: number, user: string, filled?: number) {
  const c = PLM[pl].c[ci]
  const x = c.slots[si]
  x.f = Math.max(x.f + 1, filled ?? 0)
  c.by[line] = (c.by[line] || 0) + 1
  wv(line, x.w, x.s).inp += 1
  const tx: Tx = { id, t, type: 'scan', line, user, pl, w: x.w, ctn: c.n, ci, size: x.s, qty: 1 }
  TX.push(tx)
  return tx
}

/** packing_list_id -> karton & slot (untuk memasang data isi karton dari server). */
const SLOT_BY_ID: Record<number, { pl: string; c: Carton; x: Slot }> = {}
/** tanda susunan karton per PO (daftar packing_list_id) -> susun ulang kalau packing list berubah */
const STRUCT_SIG: Record<string, string> = {}

/* ---------- isi data dari API ---------- */
export interface BoardWip {
  so_det_id: number
  ws: string
  style: string
  color: string
  size: string
  qty: number
  /** rincian saldo (hanya di daftar wip, bukan karton) */
  rcv?: number
  tin?: number
  tout?: number
  sin?: number
  sout?: number
  /** input line ini yang sudah di-undo leader */
  undo?: number
}
export interface BoardCarton extends BoardWip {
  packing_list_id: number
  no_carton: number
  barcode: string
  tipe_pack: string
  /** pcs terisi per username yang mengisi (dari packingline_input) */
  filled_by: Record<string, number> | null
  /** baris packing list sudah dihapus (qty = jumlah terisi) */
  deleted?: boolean
}
/** Input milik user login hari ini (packingline_input). */
export interface BoardInput {
  id: number
  packing_list_id: number
  so_det_id: number
  at: number
}
export interface BoardPo {
  po: string
  dest: string
  buyer: string
  tgl_shipment: string | null
  wip: BoardWip[]
  cartons: BoardCarton[]
}

export const PO_COLORS = ['#7c8cf0', '#4fb0d4', '#e0a54a', '#5fbf9c', '#e98a9a', '#a58ae0', '#e3846c', '#6a8fd6', '#d9a23f', '#8dbb62']
const COLOR_HEX: Record<string, string> = {
  NAVY: '#5b6be0', MAROON: '#c0607a', WHITE: '#a9b1bf', KHAKI: '#d4a65a', BLACK: '#4a5163', GREY: '#8f98a8', GRAY: '#8f98a8',
  RED: '#e07a6a', INDIGO: '#5a7bd6', BLUE: '#5fa9e3', PINK: '#ea8f9a', OLIVE: '#8fa95a', GREEN: '#5fbf9c', YELLOW: '#d9a23f',
  BROWN: '#b07a4f', PURPLE: '#a58ae0', ORANGE: '#e3846c', CREAM: '#d4b98a', BEIGE: '#d4b98a',
}
/** Warna titik untuk nama color garment (tebak dari kata, kalau tidak ada pakai hash). */
export function colorHex(color: string) {
  const up = color.toUpperCase()
  for (const [k, v] of Object.entries(COLOR_HEX)) if (up.includes(k)) return v
  let h = 0
  for (const ch of up) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PO_COLORS[h % PO_COLORS.length]
}

const SIZE_ORDER = ['XXXS', 'XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL']
/** Urutkan size: angka naik, lalu huruf sesuai urutan umum, sisanya alfabet. */
export function sortSizes(a: string, b: string) {
  const na = Number(a)
  const nb = Number(b)
  if (!isNaN(na) && !isNaN(nb)) return na - nb
  const ia = SIZE_ORDER.indexOf(a.toUpperCase())
  const ib = SIZE_ORDER.indexOf(b.toUpperCase())
  if (ia >= 0 && ib >= 0) return ia - ib
  if (ia >= 0) return -1
  if (ib >= 0) return 1
  return a.localeCompare(b)
}

/**
 * Masukkan data board dari API. Aman dipanggil berulang (refresh tiap 10 detik):
 * saldo WIP, isi karton & input hari ini selalu diganti dengan data server,
 * struktur karton hanya dibuat sekali (urutan / index karton tetap).
 *
 * @param me username login (isi karton miliknya ditampilkan sebagai `line`)
 */
export function applyBoard(line: string, me: string, pos: BoardPo[], inputs: BoardInput[]) {
  // semua rincian saldo dihitung ulang dari data terbaru
  Object.values(W[line] ?? {}).forEach((ws) => Object.values(ws).forEach((c) => Object.assign(c, zero())))
  const label = (user: string) => (user === me ? line : (lineFromText(user) ?? user))

  pos.forEach((b) => {
    const id = `${b.po}|${b.dest}`
    let pl = PLM[id]
    if (!pl) {
      pl = { id, po: b.po, dest: b.dest || '-', buyer: b.buyer, n: 0, start: 0, sz: [], dot: PO_COLORS[PLS.length % PO_COLORS.length], ws: [], c: [], tot: 0 }
      PLS.push(pl)
      PLM[id] = pl
    }
    const plRef = pl

    const wsKey = (r: BoardWip) => {
      const key = `${id}|${r.ws}|${r.color}`
      if (!WSM[key]) {
        WSM[key] = { id: key, ws: r.ws || '-', sc: r.style, style: '', color: r.color || '-', cc: '', po: b.po, pl: id, sz: plRef.sz, hex: colorHex(r.color) }
        plRef.ws.push(key)
      }
      if (!plRef.sz.includes(r.size)) plRef.sz.push(r.size)
      return key
    }

    b.wip.forEach((r) => {
      const v = wv(line, wsKey(r), r.size)
      if (r.rcv == null) {
        v.awal += r.qty // backend lama: hanya saldo bersih
        return
      }
      v.awal += r.rcv
      v.in += r.tin ?? 0
      v.out += r.tout ?? 0
      v.pin += r.sin ?? 0
      v.pout += r.sout ?? 0
      // input yang di-undo tetap dihitung di kolom Input, lalu dikembalikan di kolom Undo
      v.inp += r.undo ?? 0
      v.undo += r.undo ?? 0
    })

    // struktur karton: dibuat sekali, disusun ulang hanya kalau packing list berubah
    // (baris dihapus / input ulang). Karton terhapus = karton terpisah walau nomornya sama.
    const sig = b.cartons.map((r) => (r.deleted ? 'd' : '') + r.packing_list_id).join(',')
    if (b.cartons.length && STRUCT_SIG[id] !== sig) {
      STRUCT_SIG[id] = sig
      pl.c.forEach((c) => c.slots.forEach((x) => x.id != null && delete SLOT_BY_ID[x.id]))
      Object.keys(BARCODE).forEach((k) => BARCODE[k].pl === id && delete BARCODE[k])
      const byNo = new Map<string, { n: number; del: boolean; slots: Slot[] }>()
      const typeOf = new Map<string, string>()
      b.cartons.forEach((r) => {
        const w = wsKey(r)
        const key = (r.deleted ? 'd' : '') + r.no_carton
        const g = byNo.get(key) ?? { n: r.no_carton, del: !!r.deleted, slots: [] }
        g.slots.push({ id: r.packing_list_id, w, s: r.size, t: r.qty, f: 0, barcode: r.deleted ? undefined : r.barcode })
        byNo.set(key, g)
        if (r.tipe_pack) typeOf.set(key, r.tipe_pack)
        if (r.barcode && !r.deleted) BARCODE[r.barcode] = { pl: id, w, s: r.size }
      })
      pl.c = [...byNo.entries()]
        .sort((a, c) => a[1].n - c[1].n || Number(a[1].del) - Number(c[1].del)) // terhapus setelah karton aktif bernomor sama
        .map(([key, g]) => ({ n: g.n, slots: g.slots, by: {}, type: typeOf.get(key) || 'Karton', del: g.del || undefined }))
      pl.c.forEach((c) => c.slots.forEach((x) => x.id != null && (SLOT_BY_ID[x.id] = { pl: id, c, x })))
      pl.n = pl.c.length
      pl.tot = sum(pl.c.filter((c) => !c.del), ctot)
    }

    // isi karton dari server (semua line)
    pl.c.forEach((c) => (c.by = {}))
    b.cartons.forEach((r) => {
      const hit = SLOT_BY_ID[r.packing_list_id]
      if (!hit) return
      hit.x.f = 0
      if (r.deleted) hit.x.t = r.qty // target karton terhapus = jumlah terisi
      Object.entries(r.filled_by ?? {}).forEach(([user, n]) => {
        hit.x.f += n
        const k = label(user)
        hit.c.by[k] = (hit.c.by[k] || 0) + n
      })
    })

    pl.sz.sort(sortSizes)
  })

  // input hari ini milik user -> kurangi saldo & isi daftar "Input hari ini"
  TX.length = 0
  inputs.forEach((r) => {
    const hit = SLOT_BY_ID[r.packing_list_id]
    if (!hit) return
    wv(line, hit.x.w, hit.x.s).inp += 1
    TX.push({ id: r.id, t: r.at, type: 'scan', line, user: me, pl: hit.pl, w: hit.x.w, ctn: hit.c.n, ci: PLM[hit.pl].c.indexOf(hit.c), size: hit.x.s, qty: 1 })
  })
}
