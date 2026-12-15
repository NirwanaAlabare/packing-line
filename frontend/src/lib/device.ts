/**
 * true kalau layar sentuh (HP / tablet).
 * Dipakai supaya kotak scan tidak fokus otomatis — kalau fokus, keyboard HP langsung muncul.
 */
export const IS_TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
