/** Worksheet = 1 style + 1 color di dalam sebuah PO. */
export interface Worksheet {
  id: string
  ws: string
  sc: string // style code
  style: string
  color: string
  cc: string // color code (dipakai di barcode)
  po: string
  pl: string // id packing list
  sz: string[]
  hex: string
}

/** Slot di dalam karton = WS + size + target qty. */
export interface Slot {
  w: string
  s: string
  t: number // target
  f: number // terisi
  barcode?: string // barcode untuk scan (dari packing list)
  id?: number // packing_master_packing_list.id (dikirim saat input)
}

export interface Carton {
  n: number
  slots: Slot[]
  by: Record<string, number> // qty yang diisi per line
  type: string
  /** karton sudah dihapus dari packing list (isinya tetap ditampilkan, tidak bisa diisi) */
  del?: boolean
}

/** 1 PO = 1 packing list = banyak karton. */
export interface PackingList {
  id: string
  po: string
  dest: string
  buyer: string
  n: number
  start: number
  sz: string[]
  dot: string
  ws: string[]
  c: Carton[]
  tot: number
}

export interface Line {
  id: string
  op: string
}

export interface WipCounter {
  awal: number
  rcv: number
  inp: number
  undo: number
  out: number
  in: number
  pout: number
  pin: number
}

export type TxType = 'rcv' | 'scan' | 'undo' | 'switch' | 'swpo' | 'transfer'

export interface Tx {
  id: number
  t: number
  type: TxType
  line: string
  user?: string
  pl: string
  w: string
  w2?: string
  to?: string
  ctn?: number
  /** index karton di packing list (beda dengan ctn kalau ada karton terhapus bernomor sama) */
  ci?: number
  ctn2?: number
  size: string
  qty: number
  ref?: number
  note?: string
  undone?: number
}
