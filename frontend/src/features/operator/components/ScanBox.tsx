import type { Ref } from 'react'
import { ScanIcon } from '../../../components/ui/icons'
import { IS_TOUCH } from '../../../lib/device'

type Props = {
  inputRef: Ref<HTMLInputElement>
  onScan: (value: string) => void
}

/** Kotak input scan barcode. Enter = proses barcode.
 * Dibungkus <form> + enterKeyHint="go": di keyboard tablet/HP tombol Enter jadi "Go" (bukan "Next"
 * yang memindah fokus ke kotak no karton), dan submit form tetap jalan untuk scanner fisik. */
export default function ScanBox({ inputRef, onScan }: Props) {
  return (
    <form
      className="flex shrink-0 gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        const el = e.currentTarget.elements.namedItem('scan') as HTMLInputElement
        onScan(el.value)
        el.value = ''
      }}
    >
      <label className="flex h-[46px] flex-1 items-center gap-2 rounded-xl border-[1.5px] border-pri3 bg-white pr-1.5 pl-3 focus-within:border-pri focus-within:shadow-[0_0_0_3px_var(--color-pri2)]">
        <ScanIcon className="text-pri" />
        <input
          ref={inputRef}
          name="scan"
          enterKeyHint="go"
          autoFocus={!IS_TOUCH}
          placeholder="Scan barcode pcs…"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 border-0 bg-transparent text-[15px] font-semibold outline-0 placeholder:font-medium placeholder:text-[#a6adbb]"
        />
      </label>
    </form>
  )
}
