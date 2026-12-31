import { lineFromText } from '../operator/line'

/** Keterangan barang dari API leader. */
export type Item = { po: string; dest: string; ws: string; style: string; color: string; size: string }

/** Username line -> "LINE 01" (kalau tidak berpola line, tampil apa adanya). */
export const lineName = (u: string) => lineFromText(u) ?? u

/** Warna line, diulang tiap 6 line. */
export const LINE_COLORS = ['#8391ee', '#6cc4ad', '#f0b762', '#ea8f9a', '#72b4e2', '#ab8fe2']

/** Warna tetap per nomor line, supaya 1 line berwarna sama di semua tab. */
export const lineColor = (u: string) => {
  const no = Number(lineName(u).match(/\d+/)?.[0] ?? 1)
  return LINE_COLORS[(Math.max(1, no) - 1) % LINE_COLORS.length]
}

/** Cocokkan teks cari dengan beberapa nilai (persis, atau mengandung kalau ≥ 2 huruf). */
export const matchText = (qq: string, vals: (string | number)[]) =>
  !qq ||
  vals.some((t) => {
    const v = String(t).toLowerCase()
    return v === qq || (qq.length > 1 && v.includes(qq))
  })
