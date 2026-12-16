import { createContext, type ReactNode } from 'react'

/** Satu langkah tur: menyorot elemen ber-atribut data-guide="key". */
export type GuideStep = { key: string; sec: string; label: string; desc: ReactNode }
/** Satu bagian di modal panduan. `spot` = key langkah tur untuk tombol "Tunjukkan di halaman". */
export type GuideSection = { id: string; label: string; spot?: string; body: ReactNode }
export type GuideDef = {
  /** id halaman, dipakai untuk tanda "tur sudah dilihat" */
  page: string
  title: string
  sections: GuideSection[]
  steps: GuideStep[]
}

/** Aksi dari dalam modal panduan: lompat ke bagian, atau sorot elemen di halaman. */
export const GuideCtx = createContext<{ goSection: (id: string) => void; spot: (key: string) => void }>({
  goSection: () => {},
  spot: () => {},
})
