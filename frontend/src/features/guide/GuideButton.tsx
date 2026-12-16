import { BookIcon } from '../../components/ui/icons'
import { openGuide } from './guideStore'

/** Tombol Panduan di header. Di layar sempit hanya ikon. */
export default function GuideButton() {
  return (
    <button
      type="button"
      data-guide="guide"
      onClick={() => openGuide()}
      title="Panduan"
      className="flex h-8 items-center gap-1.5 rounded-[9px] border border-line bg-soft px-2 text-xs font-semibold text-ink2 hover:border-pri3 hover:bg-pri2 hover:text-pri sm:px-2.5"
    >
      <BookIcon />
      <span className="hidden sm:inline">Panduan</span>
    </button>
  )
}
