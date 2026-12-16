import { cartonIndex, cfull, csum, PLM, sal, todayStart, TX, now, WSM } from '../../store/packingStore'
import type { Carton, PackingList } from '../../types/packing'
import { sum } from '../../lib/format'

/**
 * Pisah kunci "a|b" di tanda | TERAKHIR.
 * Id PO ("PO|dest") dan id WS ("PO|dest|ws|color") sendiri mengandung |, jadi split biasa salah.
 */
export function splitKey(k: string): [string, string] {
  const i = k.lastIndexOf('|')
  return [k.slice(0, i), k.slice(i + 1)]
}

/** Index karton yang belum full. */
export const openCartons = (p: PackingList) => p.c.map((_, i) => i).filter((i) => !cfull(p.c[i]))

/** Karton masih bisa diisi line ini (ada slot kurang & saldo WIP ada). */
export const canFill = (line: string, c: Carton) => c.slots.some((x) => x.f < x.t && sal(line, x.w, x.s) > 0)

/** Pilih karton aktif otomatis: yang sudah mulai diisi dulu, lalu yang bisa diisi, lalu yang pertama. */
export function autoPick(line: string, p: PackingList): number | null {
  const open = openCartons(p)
  return (
    open.find((i) => csum(p.c[i]) > 0 && canFill(line, p.c[i])) ??
    open.find((i) => canFill(line, p.c[i])) ??
    open[0] ??
    null
  )
}

/** Statistik input line hari ini. */
export function opStats(line: string) {
  const my = TX.filter((x) => x.type === 'scan' && x.line === line && x.t >= todayStart() && !x.undone)
  const pcs = sum(my, (x) => x.qty)
  const hr = sum(my.filter((x) => x.t >= now() - 3600000), (x) => x.qty)
  // kunci = PO | index karton (karton terhapus & karton baru bernomor sama tetap terpisah)
  const keys = [...new Set(my.map((x) => x.pl + '|' + (x.ci ?? cartonIndex(x.pl, x.ctn ?? 0))))]
  const ctnFull = keys.filter((k) => {
    const [pl, i] = splitKey(k)
    const c = PLM[pl]?.c[+i]
    return !!c && cfull(c)
  }).length
  return { my, pcs, hr, ctn: keys.length, ctnFull, keys }
}

/**
 * WS di PO ini yang barcode-nya dipakai bersama WS lain (mis. TOP & BOTTOM satu set, barcode sama).
 * Kosong = tidak perlu pilihan mode scan.
 */
export function setWs(p: PackingList): string[] {
  const by = new Map<string, Set<string>>()
  for (const c of p.c)
    for (const y of c.slots) {
      if (!y.barcode) continue
      if (!by.has(y.barcode)) by.set(y.barcode, new Set())
      by.get(y.barcode)!.add(y.w)
    }
  const ws = new Set<string>()
  for (const s of by.values()) if (s.size > 1) s.forEach((w) => ws.add(w))
  return p.ws.filter((w) => ws.has(w))
}

/**
 * Nama WS untuk mode scan.
 * - short: kata yang sama di semua style dibuang ("TOP PDL PERANG HUTAN" -> "TOP")
 * - full : style lengkap
 * Kalau nama kembar (style sama), ditambah nomor WS / color supaya bisa dibedakan.
 */
export function wsNames(ids: string[]): Record<string, { short: string; full: string }> {
  // nama style bisa ada di kode style (sc) dan/atau style, jadi digabung
  const styleOf = (w: string) => `${WSM[w].sc} ${WSM[w].style}`.trim()
  const words = ids.map((w) => styleOf(w).split(/\s+/).filter(Boolean))
  const common = new Set((words[0] ?? []).filter((t) => words.every((ws) => ws.includes(t))))
  const out: Record<string, { short: string; full: string }> = {}
  ids.forEach((w, i) => {
    const x = WSM[w]
    out[w] = { short: words[i].filter((t) => !common.has(t)).join(' '), full: styleOf(w) || `WS ${x.ws}` }
  })
  const dupS = (v: string) => !v || ids.filter((w) => out[w].short === v).length > 1
  const dupF = (v: string) => ids.filter((w) => out[w].full === v).length > 1
  for (const w of ids) {
    const x = WSM[w]
    if (dupS(out[w].short)) out[w].short = `${x.ws} ${x.color}`.trim()
    if (dupF(out[w].full)) out[w].full = `${out[w].full} · WS ${x.ws} ${x.color}`
  }
  return out
}
