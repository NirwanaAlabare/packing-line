import type { CSSProperties, KeyboardEvent, Ref } from 'react'
import { cn } from '../../lib/format'
import { SearchIcon } from './icons'

type Props = {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
  inputRef?: Ref<HTMLInputElement>
  inputMode?: 'text' | 'numeric'
  className?: string
  inputClassName?: string
  /** Warna border saat fokus. Default warna utama. */
  accent?: string
}

export default function SearchInput({ value, onChange, placeholder, onKeyDown, inputRef, inputMode, className, inputClassName, accent }: Props) {
  return (
    <label
      className={cn(
        'flex h-[30px] shrink-0 items-center gap-1.5 rounded-[9px] border border-line bg-soft px-2.5 text-mute',
        'focus-within:border-(--c) focus-within:bg-white',
        className,
      )}
      style={{ '--c': accent ?? 'var(--color-pri)' } as CSSProperties}
    >
      <SearchIcon />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        inputMode={inputMode}
        autoComplete="off"
        className={cn('w-[104px] border-0 bg-transparent text-xs font-semibold text-ink outline-0', inputClassName)}
      />
    </label>
  )
}
