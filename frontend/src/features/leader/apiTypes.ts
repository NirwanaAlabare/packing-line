import { lineFromText } from '../operator/line'

/** Keterangan barang dari API leader. */
export type Item = { po: string; dest: string; ws: string; style: string; color: string; size: string }

/** Username line -> "LINE 01" (kalau tidak berpola line, tampil apa adanya). */
export const lineName = (u: string) => lineFromText(u) ?? u

/** Cocokkan teks cari dengan beberapa nilai (persis, atau mengandung kalau ≥ 2 huruf). */
export const matchText = (qq: string, vals: (string | number)[]) =>
  !qq ||
  vals.some((t) => {
    const v = String(t).toLowerCase()
    return v === qq || (qq.length > 1 && v.includes(qq))
  })
