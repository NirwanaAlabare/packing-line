import { cartonIndex, cfull, csum, PLM, sal, todayStart, TX, now } from '../../store/packingStore'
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
