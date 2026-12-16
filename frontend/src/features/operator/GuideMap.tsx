import { Zone } from '../guide/ui'

// warna kotak karton (sama dengan CartonGrid)
const CT = {
  empty: '#fafbfc',
  part: '#fff7ea',
  full: '#e8f6f0',
  del: '#fff4f5',
}

/** Peta mini layar operator. Nomor = langkah tur (data-guide di komponen aslinya). */
export default function OperatorMap() {
  const tiles = ['full', 'full', 'full', 'part', 'part', 'empty', 'empty', 'empty', 'del', 'empty', 'empty', 'empty'] as const
  return (
    <div className="max-w-[760px] rounded-xl border border-line bg-soft p-3.5">
      {/* header */}
      <div className="flex h-8 items-center gap-2 rounded-lg border border-line bg-white px-2.5">
        <i className="h-4 w-4 rounded-[5px] bg-pri" />
        <b className="text-[11.5px]">Packing Line</b>
        <span className="flex-1" />
        <Zone n={1} spot="guide" sec="peta" title="Panduan" desc="Membuka halaman bantuan ini kapan saja." tipRight className="p-0.5">
          <i className="block h-4 w-14 rounded bg-pri2" />
        </Zone>
        <i className="h-5 w-5 rounded-full bg-pri3" />
      </div>

      <div className="mt-3 grid grid-cols-[minmax(70px,0.32fr)_1fr] gap-3">
        {/* daftar PO */}
        <Zone n={2} spot="po" sec="po" title="Daftar PO" desc="PO di line ini beserta saldo WIP. Klik untuk memilih PO." className="rounded-lg border border-line bg-white p-1.5">
          <div className="flex flex-col gap-1">
            {['#5b6be0', '#2f9e84', '#d4912b', '#8862cf', '#3d8fcb'].map((c, i) => (
              <i key={c} className="block h-5 rounded-[5px] border-l-[3px] bg-soft" style={{ borderColor: c, background: i === 0 ? '#eef0fd' : undefined }} />
            ))}
          </div>
        </Zone>

        <div className="flex min-w-0 flex-col gap-2.5">
          <Zone n={3} spot="stats" sec="ringkasan" title="Kartu ringkasan" desc="Input hari ini, saldo WIP line, dan progress PO. Klik untuk rinciannya." className="grid grid-cols-[1.7fr_1fr_1fr] gap-1.5 p-0.5">
            <i className="block h-6 rounded-md bg-pri2" />
            <i className="block h-6 rounded-md bg-warn2" />
            <i className="block h-6 rounded-md bg-sky2" />
          </Zone>

          <Zone n={4} spot="scan" sec="scan" title="Scan barcode pcs" desc="Scan satu pcs = +1 ke karton aktif. Berbunyi saat berhasil / gagal." className="h-6 rounded-md border-[1.5px] border-pri3 bg-white" />

          <Zone n={5} spot="cartons" sec="karton" title="Daftar karton" desc="Semua karton PO terpilih. Warna menunjukkan isinya. Klik untuk memilih karton." className="rounded-lg border border-line bg-white p-1.5">
            <div className="grid grid-cols-[repeat(12,1fr)] gap-1">
              {tiles.map((t, i) => (
                <i key={i} className={`block h-4 rounded-[4px] border ${t === 'del' ? 'border-dashed border-bad' : 'border-line'}`} style={{ background: CT[t] }} />
              ))}
            </div>
          </Zone>

          <Zone n={6} spot="active" sec="aktif" title="Karton aktif" desc="Isi karton yang sedang diisi, per color × size, dengan sisa WIP dan barcode." className="rounded-lg border border-line bg-white p-1.5">
            <div className="grid grid-cols-[1.4fr_repeat(4,1fr)] gap-1">
              <i className="block h-7 rounded bg-soft" />
              {[0, 1, 2, 3].map((i) => (
                <i key={i} className="block h-7 rounded" style={{ background: i === 0 ? CT.full : '#eef0fd' }} />
              ))}
            </div>
          </Zone>
        </div>
      </div>

      {/* footer */}
      <Zone n={7} spot="footer" sec="footer" title="Status koneksi & layar penuh" desc="Hijau = terhubung ke server. Tombol layar penuh untuk tablet." className="mt-3 flex h-5 items-center justify-end gap-2 rounded-md border border-line bg-white px-2">
        <i className="h-2 w-10 rounded bg-line" />
        <i className="h-2 w-2 rounded-full bg-ok" />
      </Zone>
    </div>
  )
}
