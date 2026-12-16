/**
 * true kalau layar sentuh (HP / tablet).
 * Dipakai supaya kotak scan tidak fokus otomatis — kalau fokus, keyboard HP langsung muncul.
 */
export const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches

/**
 * true kalau tablet: layar sentuh (any-pointer, supaya iPad + keyboard/trackpad tetap terdeteksi) dan lebar >= 768px.
 * Di tablet kotak scan tetap fokus (untuk alat scanner) tapi keyboard layar disembunyikan.
 */
export const IS_TABLET =
  typeof window !== 'undefined' && window.matchMedia('(any-pointer: coarse) and (min-width: 768px)').matches
