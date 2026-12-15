/** Tanggal shipment "YYYY-MM-DD": sisa hari & label pendek. */
import { DAY_MS, fromYmd, startOfToday } from './date'

const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** Hari menuju shipment (0 = hari ini, negatif = lewat). `today` = jam 00:00 hari ini (default: sekarang). */
export const shipDaysOf = (s: string, today = startOfToday()) => Math.round((fromYmd(s) - today) / DAY_MS)

/** Contoh "Sen, 21 Des" (withYear: "Sen, 21 Des 2026"). */
export const shipLabel = (s: string, withYear = false) => {
  const d = new Date(fromYmd(s))
  return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`
}
