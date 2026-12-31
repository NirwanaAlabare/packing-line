import { ApiError, tokenStore } from './api'
import { API_URL } from './base'

/**
 * Unduh file dari backend (dengan token login) sambil melaporkan progres.
 * onProgress(null) = server masih menyiapkan file; onProgress(0..1) = sedang diunduh
 * (NaN kalau ukuran file tidak diketahui). Selesai = file sudah utuh diterima lalu disimpan.
 */
export async function downloadFile(path: string, fallbackName: string, onProgress: (p: number | null) => void) {
  const token = tokenStore.get()
  onProgress(null)
  let res: Response
  try {
    res = await fetch(API_URL + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  } catch {
    throw new ApiError(0, 'Tidak bisa terhubung ke server. Pastikan backend sudah jalan.')
  }
  if (!res.ok) {
    const data = await res.json().catch(() => null)
    throw new ApiError(res.status, data?.message ?? `Gagal mengunduh (${res.status})`)
  }

  const total = Number(res.headers.get('Content-Length')) || 0
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let got = 0
  onProgress(total ? 0 : NaN)
  if (res.body) {
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      got += value.length
      onProgress(total ? Math.min(1, got / total) : NaN)
    }
  } else {
    chunks.push(new Uint8Array(await res.arrayBuffer()))
  }

  const name = /filename="?([^";]+)"?/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName
  const blob = new Blob(chunks, { type: res.headers.get('Content-Type') ?? 'application/octet-stream' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
