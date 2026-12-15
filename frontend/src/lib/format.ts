export const fmt = (n: number) => Number(n).toLocaleString('id-ID')
export const pad = (n: number) => String(n).padStart(2, '0')

/** Jam:menit, contoh 10:04 */
export const hm = (t: number) => {
  const d = new Date(t)
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

/** Tanggal/bulan, contoh 10/12 */
export const dm = (t: number) => {
  const d = new Date(t)
  return pad(d.getDate()) + '/' + pad(d.getMonth() + 1)
}

export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

export const sum = <T,>(arr: T[], f: (x: T) => number) => arr.reduce((acc, x) => acc + f(x), 0)

/** Gabung className, abaikan yang kosong/false. */
export const cn = (...cls: (string | false | null | undefined)[]) => cls.filter(Boolean).join(' ')
