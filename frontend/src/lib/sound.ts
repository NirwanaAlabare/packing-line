/**
 * Bunyi umpan balik scan (dibuat langsung lewat Web Audio, tanpa file audio).
 * - ok   : "ting" pendek naik  -> scan berhasil tersimpan
 * - done : 3 nada naik         -> karton FULL
 * - bad  : "buzz" rendah 2x    -> gagal / ditolak
 */
export type SoundKind = 'ok' | 'done' | 'bad'

/**
 * Pengali volume semua bunyi (1 = normal). Hasilnya dilewatkan soft-clip (tanh) supaya bisa
 * sampai batas maksimal tanpa pecah kasar; makin besar makin keras & makin "tebal".
 */
const LOUD = 8

let ctx: AudioContext | null = null
let out: AudioNode | null = null

/** Kurva soft-clip: sinyal besar dibulatkan mendekati ±1 (volume maksimum perangkat). */
function softClip(): Float32Array<ArrayBuffer> {
  const n = 2048
  const c = new Float32Array(n)
  for (let i = 0; i < n; i++) c[i] = Math.tanh(((i / (n - 1)) * 2 - 1) * 3)
  return c
}

function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  if (!ctx) {
    ctx = new AudioContext()
    const master = ctx.createGain()
    master.gain.value = LOUD
    const clip = ctx.createWaveShaper()
    clip.curve = softClip()
    clip.oversample = '4x'
    master.connect(clip).connect(ctx.destination)
    out = master
  }
  // browser menahan audio sampai ada interaksi user; scan/klik/ketik sudah dihitung interaksi
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/** Satu nada: frekuensi `f` Hz, mulai `at` detik dari sekarang, lama `dur` detik. */
function tone(a: AudioContext, f: number, at: number, dur: number, type: OscillatorType, vol: number) {
  const t0 = a.currentTime + at
  const osc = a.createOscillator()
  const g = a.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(f, t0)
  g.gain.setValueAtTime(0.0001, t0)
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01)
  g.gain.setValueAtTime(vol, t0 + dur * 0.6) // tahan volume penuh dulu supaya lebih terdengar
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(g).connect(out ?? a.destination)
  osc.start(t0)
  osc.stop(t0 + dur + 0.02)
}

export function playSound(kind: SoundKind) {
  const a = audio()
  if (!a) return
  if (kind === 'ok') {
    tone(a, 880, 0, 0.09, 'sine', 0.35)
    tone(a, 1320, 0.08, 0.14, 'sine', 0.35)
  } else if (kind === 'done') {
    tone(a, 784, 0, 0.12, 'sine', 0.35)
    tone(a, 988, 0.12, 0.12, 'sine', 0.35)
    tone(a, 1319, 0.24, 0.28, 'sine', 0.35)
  } else {
    tone(a, 220, 0, 0.16, 'square', 0.18)
    tone(a, 180, 0.2, 0.24, 'square', 0.18)
  }
}
