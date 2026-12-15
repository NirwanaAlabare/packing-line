import { useSyncExternalStore } from 'react'

/**
 * Data packing disimpan sebagai objek biasa yang diubah langsung (mutable).
 * Setiap kali data berubah panggil `notifyChange()`, lalu komponen yang
 * memakai `useStoreVersion()` akan render ulang.
 */
let version = 0
const listeners = new Set<() => void>()

export function notifyChange() {
  version++
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => {
    listeners.delete(cb)
  }
}

export function useStoreVersion() {
  return useSyncExternalStore(subscribe, () => version)
}
