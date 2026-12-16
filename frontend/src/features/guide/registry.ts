import type { Role } from '../auth/types'
import { operatorGuide } from '../operator/guide'
import type { GuideDef } from './context'

/** Panduan per peran. Peran yang belum punya panduan: tombol Panduan tidak tampil. */
export const GUIDES: Partial<Record<Role, GuideDef>> = {
  operator: operatorGuide,
}
