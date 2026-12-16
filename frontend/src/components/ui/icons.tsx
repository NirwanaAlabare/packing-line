type IconProps = { size?: number; className?: string }

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export const BoxIcon = ({ size = 15, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
    <path d="M3 8l9 5 9-5M12 13v8" />
  </svg>
)

export const LayerIcon = ({ size = 15, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M12 3l9 5-9 5-9-5z" />
    <path d="M3 13l9 5 9-5" />
  </svg>
)

export const ChartIcon = ({ size = 15, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2.2} className={className}>
    <path d="M5 20V11M12 20V5M19 20v-6" />
  </svg>
)

export const ScanIcon = ({ size = 20, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M3 7V4h3M21 7V4h-3M3 17v3h3M21 17v3h-3M7 8v8M10 8v8M13 8v8M17 8v8" />
  </svg>
)

export const LogoutIcon = ({ size = 15, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
  </svg>
)

export const UserIcon = ({ size = 15, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
  </svg>
)

export const LockIcon = ({ size = 15, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
)

export const SearchIcon = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2.2} className={className}>
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
)

export const EyeIcon = ({ size = 16, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
)

export const EyeOffIcon = ({ size = 16, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.6 3.5M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.6 4.7-1.4" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="M3 3l18 18" />
  </svg>
)

export const ExpandIcon = ({ size = 13, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2.2} className={className}>
    <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
  </svg>
)

export const ShrinkIcon = ({ size = 13, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2.2} className={className}>
    <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
  </svg>
)

export const BookIcon = ({ size = 14, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
  </svg>
)

export const KeyboardIcon = ({ size = 16, className }: IconProps) => (
  <svg {...base(size)} strokeWidth={2} className={className}>
    <rect x="2" y="5" width="20" height="14" rx="2" />
    <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M10 13h4M7 16h10" />
  </svg>
)
