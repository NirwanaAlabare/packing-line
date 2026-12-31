import { useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { EyeIcon, EyeOffIcon, LockIcon, UserIcon } from '../components/ui/icons'
import { useAuth } from '../features/auth/AuthContext'
import { ROLE_HOME } from '../features/auth/types'
import { LOGO_URL } from '../lib/base'
import { cn } from '../lib/format'

const field = 'relative flex items-center'
const fieldIcon = 'pointer-events-none absolute left-3 text-mute'

/** Contoh karton untuk ilustrasi panel kiri: 'full' | angka terisi (dari 26) | 0 = kosong */
const DEMO_CARTONS: ('full' | number)[] = ['full', 'full', 'full', 'full', 'full', 18, 'full', 'full', 9, 0, 0, 0]

/** Ilustrasi mini layar operator (hanya di layar lebar): grid karton + progress PO. */
function CartonIllustration() {
  return (
    <div className="w-full max-w-[340px] min-[1200px]:max-w-[440px] 2xl:max-w-[520px] rounded-2xl 2xl:p-5 border border-white/25 bg-white/12 p-4 short:p-3 shadow-[0_20px_50px_rgba(10,45,80,.25)] backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between gap-3 text-[12px] short:mb-2 2xl:text-sm">
        <b>PO 4501223</b>
        <span className="text-white/75">✈ Jepang · Tokyo</span>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {DEMO_CARTONS.map((c, i) => (
          <div
            key={i}
            className={cn(
              'relative flex h-10 min-[1200px]:h-12 2xl:h-14 short:h-8 xshort:h-7 flex-col items-center justify-center overflow-hidden rounded-lg text-[11px] 2xl:text-[13px] leading-tight font-bold',
              c === 'full' && 'bg-white text-ok',
              typeof c === 'number' && c > 0 && 'bg-white text-[#9a6a1d]',
              c === 0 && 'border border-white/35 text-white/75',
              i === 5 && 'ring-2 ring-white ring-offset-2 ring-offset-[#3a8bc9]',
            )}
          >
            #{i + 1}
            <small className="text-[8.5px] font-semibold opacity-80">{c === 'full' ? '✓' : c ? `${c}/26` : '·'}</small>
            {typeof c === 'number' && c > 0 && <i className="absolute bottom-0 left-0 h-[3px] bg-[#efb45f]" style={{ width: `${(c / 26) * 100}%` }} />}
          </div>
        ))}
      </div>
      <div className="mt-3.5 flex items-center justify-between text-[11px] text-white/80 short:mt-2 xshort:mt-1.5 2xl:text-[13px]">
        <span>Progress PO</span>
        <b className="text-white">62%</b>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/20">
        <i className="block h-full w-[62%] rounded-full bg-white" />
      </div>
    </div>
  )
}

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (loading) return
    if (!username.trim() || !password) {
      setError('Username dan password wajib diisi')
      return
    }
    setLoading(true)
    setError('')
    try {
      const user = await login(username.trim(), password)
      // tutup keyboard layar dulu, supaya halaman berikutnya mengukur tinggi layar penuh
      ;(document.activeElement as HTMLElement | null)?.blur()
      // kembali ke halaman yang tadi dibuka (kalau sesuai role), kalau tidak ke halaman role-nya
      const from = (location.state as { from?: string } | null)?.from
      navigate(from && from.startsWith(ROLE_HOME[user.role]) ? from : ROLE_HOME[user.role], { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk')
      setLoading(false)
    }
  }

  return (
    /*
     * HP          : header ungu + lembar putih (form) yang naik menutupi bawah header
     * Tablet      : latar ungu penuh, judul + ilustrasi + kartu form di tengah layar
     * Layar lebar : split kiri (ungu) – kanan (form)
     */
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-linear-135 from-[#35a2e4] via-pri to-[#12507f] md:justify-center md:py-6 tab:grid tab:grid-cols-[1.1fr_1fr] tab:py-0">
      {/* hiasan lingkaran samar */}
      <span className="pointer-events-none absolute -top-24 -right-20 h-72 w-72 rounded-full bg-white/10" />
      <span className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-white/[.07]" />

      {/* ===== panel ungu ===== */}
      <aside className="relative px-5 pt-7 pb-12 text-white sm:px-8 md:pt-0 md:pb-6 md:text-center tab:flex tab:flex-col tab:p-12 tab:text-left 2xl:px-20 tab:short:px-10 tab:short:py-6 tab:xshort:py-4">
        <div className="relative flex items-center gap-2.5 md:justify-center tab:mb-6 tab:justify-start tab:short:mb-4 tab:xshort:mb-3">
          <div className="h-10 w-10 overflow-hidden rounded-[11px] bg-white 2xl:h-12 2xl:w-12">
            <img src={LOGO_URL} alt="" className="h-full w-full scale-115" />
          </div>
          <b className="text-[15px] font-bold 2xl:text-lg">Packing Line</b>
        </div>

        <div className="relative mt-6 md:mt-4 tab:mt-auto">
          <h1 className="text-[22px] leading-tight font-extrabold sm:text-[26px] tab:text-[34px] tab:short:text-[28px] tab:xshort:text-[24px] 2xl:text-[46px]">
            Pantau packing
            <br className="hidden tab:block" /> per karton, real-time.
          </h1>
          <p className="mt-2 max-w-md text-[12.5px] text-white/80 md:mx-auto md:text-[13px] tab:mx-0 tab:text-sm 2xl:mt-3 2xl:max-w-lg 2xl:text-base">
            Scan pcs, isi karton sesuai packing list, dan lihat saldo WIP tiap line dalam satu layar.
          </p>
        </div>

        {/* judul + ilustrasi ada di tengah vertikal (mt-auto/mb-auto); mb/mt di logo & © = jarak minimal */}
        {/* ilustrasi karton hanya di layar lebar (HP & tablet portrait tanpa ilustrasi) */}
        <div className="relative mt-10 mb-auto hidden tab:block tab:short:mt-5 tab:xshort:mt-3">
          <CartonIllustration />
        </div>

        <p className="relative hidden text-[11px] text-white/60 tab:mt-6 tab:block tab:short:mt-3 2xl:text-xs">© {new Date().getFullYear()} Packing Line</p>
      </aside>

      {/* ===== panel kanan: form ===== */}
      <main className="relative z-10 -mt-6 flex flex-1 justify-center rounded-t-[28px] bg-white px-5 pt-8 pb-6 sm:px-8 md:mx-auto md:mt-0 md:w-[calc(100%-48px)] md:max-w-[440px] md:flex-none md:rounded-3xl md:p-8 md:shadow-[0_24px_60px_rgba(10,45,80,.3)] tab:m-0 tab:w-auto tab:max-w-none tab:items-center tab:rounded-none tab:px-8 tab:py-8 tab:shadow-none">
        <div className="w-full max-w-[360px] 2xl:max-w-[420px]">
          <div className="mb-6 tab:short:mb-4">
            <h2 className="text-xl font-extrabold 2xl:text-[28px]">Selamat datang</h2>
            <p className="mt-1 text-[12.5px] text-mute 2xl:text-sm">Masuk ke akun Packing Line Anda</p>
          </div>

          <form
            className="space-y-3.5"
            onSubmit={onSubmit}
            noValidate
          >
            {error && (
              <div role="alert" className="rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="username" className="ttl mb-1.5 block">
                Username
              </label>
              <div className={field}>
                <UserIcon className={fieldIcon} />
                <input
                  id="username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="inp h-11 bg-soft pl-9 focus:bg-white 2xl:h-12 2xl:text-[15px]"
                  placeholder="Masukkan username"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="ttl mb-1.5 block">
                Password
              </label>
              <div className={field}>
                <LockIcon className={fieldIcon} />
                <input
                  id="password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="inp h-11 bg-soft pr-11 pl-9 focus:bg-white 2xl:h-12 2xl:text-[15px]"
                  placeholder="Masukkan password"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((s) => !s)}
                  aria-label={showPass ? 'Sembunyikan password' : 'Lihat password'}
                  title={showPass ? 'Sembunyikan password' : 'Lihat password'}
                  className="absolute right-1.5 grid h-8 w-8 place-items-center rounded-md text-mute hover:bg-pri2 hover:text-pri"
                >
                  {showPass ? <EyeOffIcon /> : <EyeIcon />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="btn btn-pri mt-2 h-11 w-full 2xl:h-12 2xl:text-[15px] shadow-[0_8px_20px_rgba(27,116,187,.3)]">
              {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              {loading ? 'Memproses…' : 'Masuk'}
            </button>
          </form>

          <p className="mt-8 text-center text-[11px] text-mute md:mt-6 tab:hidden">© {new Date().getFullYear()} Packing Line</p>
        </div>
      </main>
    </div>
  )
}
