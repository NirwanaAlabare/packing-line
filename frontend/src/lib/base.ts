/** Awalan semua alamat aplikasi, contoh "/packing-line" (diatur lewat `base` di vite.config.ts). */
export const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, '')

/** Logo aplikasi (file public/logo.png). */
export const LOGO_URL = BASE_PATH + '/logo.png'

/** Alamat API backend, contoh "/packing-line/api". */
export const API_URL = BASE_PATH + '/api'
