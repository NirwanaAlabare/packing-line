import { useState, type ReactNode, type RefObject } from 'react'
import { KeyboardIcon, ScanIcon } from '../../../components/ui/icons'
import { IS_TABLET, IS_TOUCH } from '../../../lib/device'
import { cn } from '../../../lib/format'

type Props = {
  inputRef: RefObject<HTMLInputElement | null>
  onScan: (value: string) => void
  /** isi tambahan di sisi kanan kotak (mis. pilihan mode scan) */
  extra?: ReactNode
}

/** Kotak input scan barcode. Enter = proses barcode.
 * Dibungkus <form> + enterKeyHint="go": di keyboard tablet/HP tombol Enter jadi "Go" (bukan "Next"
 * yang memindah fokus ke kotak no karton), dan submit form tetap jalan untuk scanner fisik.
 * Tablet: kotak tetap fokus untuk alat scanner, tapi keyboard layar disembunyikan (inputMode="none").
 * Tombol keyboard di kanan untuk mengetik barcode manual. */
export default function ScanBox({ inputRef, onScan, extra }: Props) {
  // tablet: keyboard layar baru muncul kalau operator menekan tombol keyboard
  const [kbd, setKbd] = useState(false)
  const showKbd = () => {
    const el = inputRef.current
    if (!el) return
    // inputMode baru terpakai saat fokus ulang: blur dulu (onBlur mematikan kbd), baru nyalakan & fokus lagi
    el.blur()
    setKbd(true)
    setTimeout(() => el.focus(), 30)
  }

  return (
    <form
      data-guide="scan"
      className="flex shrink-0 gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const el = e.currentTarget.elements.namedItem('scan') as HTMLInputElement
        onScan(el.value)
        el.value = ''
      }}
    >
      <label className="flex h-[46px] min-w-0 flex-1 items-center gap-1.5 rounded-xl border-[1.5px] border-pri3 bg-white pr-1 pl-2.5 sm:gap-2 sm:pr-1.5 sm:pl-3 focus-within:border-pri focus-within:shadow-[0_0_0_3px_var(--color-pri2)]">
        <ScanIcon className="text-pri" />
        <input
          ref={inputRef}
          name="scan"
          enterKeyHint="go"
          inputMode={IS_TABLET && !kbd ? 'none' : undefined}
          onBlur={() => setKbd(false)}
          autoFocus={!IS_TOUCH || IS_TABLET}
          placeholder="Scan barcode pcs…"
          autoComplete="off"
          spellCheck={false}
          className="min-w-[64px] flex-1 border-0 bg-transparent text-[15px] font-semibold outline-0 placeholder:font-medium placeholder:text-[#a6adbb]"
        />
        {IS_TABLET && (
          <button
            type="button"
            title={kbd ? 'Keyboard aktif' : 'Ketik manual (tampilkan keyboard)'}
            onPointerDown={(e) => e.preventDefault()}
            onClick={showKbd}
            className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-[8px]', kbd ? 'bg-pri2 text-pri' : 'text-mute hover:text-pri')}
          >
            <KeyboardIcon />
          </button>
        )}
        {extra}
      </label>
    </form>
  )
}
