import type { GuideDef } from '../guide/context'
import { Dot, Flow, List, Rows } from '../guide/ui'
import OperatorMap from './GuideMap'

export const operatorGuide: GuideDef = {
  page: 'operator',
  title: 'Layar Operator',
  steps: [
    { key: 'guide', sec: 'peta', label: 'Panduan', desc: <>Tombol <b>Panduan</b> membuka halaman bantuan ini kapan saja.</> },
    { key: 'po', sec: 'po', label: 'Daftar PO', desc: <>PO yang ada di line ini. Angka kanan = <b>saldo WIP</b> yang belum diinput. Klik PO untuk memilihnya.</> },
    { key: 'stats', sec: 'ringkasan', label: 'Kartu ringkasan', desc: <><b>Input hari ini</b>, <b>Saldo WIP</b> line, dan <b>Progress PO</b>. Klik kartu untuk melihat rinciannya.</> },
    { key: 'scan', sec: 'scan', label: 'Scan barcode pcs', desc: <>Scan barcode satu pcs, otomatis <b>+1</b> ke karton aktif. Ada bunyi saat berhasil, gagal, atau karton full.</> },
    { key: 'mode', sec: 'mode', label: 'Mode scan (1 set / per WS)', desc: <>Hanya muncul kalau barcode sama dipakai beberapa WS. <b>Set</b> = sekali scan masuk ke semua WS; <b>TOP</b> / <b>BOTTOM</b> = ke WS itu saja.</> },
    { key: 'cartons', sec: 'karton', label: 'Daftar karton', desc: <>Semua karton PO terpilih. Cari nomor karton atau filter <b>Belum full / Full / Semua</b>. Klik karton untuk mengisinya.</> },
    { key: 'active', sec: 'aktif', label: 'Karton aktif', desc: <>Karton yang sedang diisi: target per color × size, <b>WIP</b> tersisa, dan <b>barcode</b>-nya.</> },
    { key: 'footer', sec: 'footer', label: 'Koneksi & layar penuh', desc: <><b>Terhubung</b> hijau = scan tersimpan ke server. <b>Layar penuh</b> menyembunyikan bar browser di tablet.</> },
  ],
  sections: [
    {
      id: 'peta',
      label: 'Peta halaman',
      body: (
        <>
          <p className="mb-2.5 text-[12.5px] text-mute">
            Klik <b>nomor</b> untuk membaca penjelasannya, atau klik <b>kotaknya</b> untuk melihat langsung di halaman.
          </p>
          <OperatorMap />
        </>
      ),
    },
    {
      id: 'alur',
      label: 'Alur singkat',
      body: (
        <>
          <Flow
            items={[
              ['Pilih PO', 'dari daftar kiri'],
              ['Pilih karton', 'otomatis karton berikutnya'],
              ['Scan barcode pcs', '1 scan = +1 pcs'],
              ['Karton full', 'tutup & label karton'],
            ]}
          />
          <List>
            <li>Karton aktif dipilih otomatis: karton yang sudah mulai diisi dan masih bisa diisi didahulukan, lalu karton kosong berikutnya. Setelah full, karton berikutnya langsung aktif.</li>
            <li>Barcode milik PO lain di line ini? Layar pindah ke PO itu dan langsung diinput.</li>
            <li>Data diperbarui otomatis tiap 10 detik, termasuk input dari line lain di karton yang sama.</li>
          </List>
        </>
      ),
    },
    {
      id: 'po',
      label: 'Daftar PO',
      spot: 'po',
      body: (
        <>
          <Rows
            rows={[
              ['Angka kanan', 'Saldo WIP PO itu di line ini: output packing yang belum diinput ke karton. Merah = 0.'],
              ['Persen kecil', 'Progress packing PO (isi karton dibanding total packing list).'],
              ['Cari PO / WS', 'Mencari berdasarkan nomor PO, WS, color, atau style.'],
            ]}
          />
          <List>
            <li>
              PO tampil kalau <b>masih ada saldo WIP</b>, atau ada output / input <b>hari ini</b>. PO yang saldonya 0 hilang esok harinya.
            </li>
            <li>Di HP / tablet tegak, daftar PO berupa strip yang bisa digeser ke samping.</li>
          </List>
        </>
      ),
    },
    {
      id: 'ringkasan',
      label: 'Kartu ringkasan',
      spot: 'stats',
      body: (
        <Rows
          rows={[
            [<><Dot c="#1b74bb" />Input hari ini</>, 'Total pcs yang diinput line ini hari ini, ke berapa karton, dan berapa yang sudah full. Klik untuk daftar input per karton.'],
            [<><Dot c="#c98625" />Saldo WIP</>, 'Total saldo WIP line ini (semua PO). Klik untuk rincian per WS dan size.'],
            [<><Dot c="#5b6be0" />Progress PO</>, 'Progress PO yang sedang dipilih. Klik untuk melihat order, packing, dan WIP per PO.'],
          ]}
        />
      ),
    },
    {
      id: 'scan',
      label: 'Scan barcode pcs',
      spot: 'scan',
      body: (
        <>
          <List>
            <li>
              Scan barcode satu pcs (atau ketik lalu <b>Enter</b>). Kalau barcode cocok dengan karton aktif, langsung <b>+1</b> dan tersimpan ke server.
            </li>
            <li>
              Barcode sama di beberapa WS dalam satu karton (mis. <b>TOP & BOTTOM</b>): hasil scan mengikuti <b>mode</b> di sisi kanan kotak scan.
            </li>
            <li>Barcode milik karton lain di PO ini: muncul info karton mana yang masih butuh item itu.</li>
            <li>Server mengecek ulang sebelum menyimpan: karton belum full dan saldo WIP masih ada. Kalau 2 line scan bersamaan untuk sisa 1 pcs, hanya satu yang masuk.</li>
            <li>
              Di PC dan tablet, kotak scan otomatis fokus untuk alat scanner. Di tablet keyboard layar tidak muncul; tekan ikon <b>keyboard</b> di kotak scan untuk mengetik barcode manual.
            </li>
          </List>
          <div className="mt-2.5">
            <Rows
              rows={[
                [<><Dot c="#2f9e84" />Berhasil</>, 'Popup hijau + bunyi "ting-ting". Kotak size ikut berkedip.'],
                [<><Dot c="#1b74bb" />Karton full</>, 'Popup + 3 nada naik. Tutup & label karton, karton berikutnya otomatis aktif.'],
                [<><Dot c="#d65f69" />Gagal</>, 'Popup merah + bunyi "buzz", kotak size bergetar. Baca keterangan di popup.'],
              ]}
            />
          </div>
        </>
      ),
    },
    {
      id: 'karton',
      label: 'Daftar karton',
      spot: 'cartons',
      body: (
        <>
          <Rows
            rows={[
              [<><Dot c="#e6e9ef" />Kosong</>, 'Belum ada isi.'],
              [<><Dot c="#efb45f" />Terisi sebagian</>, 'Angka = isi / target, garis bawah = progres.'],
              [<><Dot c="#2f9e84" />Full</>, 'Sudah penuh. Klik untuk melihat detail isi dan riwayat input.'],
              [<><Dot c="#fff4f5" dashed />Dihapus</>, 'Baris karton dihapus dari packing list setelah ada isinya. Isinya tetap ditampilkan, tapi tidak bisa diisi lagi.'],
            ]}
          />
          <List>
            <li>
              <b>Cari no karton</b> lalu Enter untuk langsung memilih karton itu.
            </li>
            <li>
              Filter <b>Belum full</b>, <b>Full</b>, atau <b>Semua</b>. Chip WS di atas grid menunjukkan worksheet dan color di PO ini.
            </li>
          </List>
        </>
      ),
    },
    {
      id: 'aktif',
      label: 'Karton aktif',
      spot: 'active',
      body: (
        <>
          <List>
            <li>
              Tombol <b>‹ ›</b> pindah ke karton belum full sebelumnya / berikutnya. <b>Diisi oleh</b> menunjukkan line yang ikut mengisi karton ini.
            </li>
            <li>Tiap kotak = satu color × size: isi / target, sisa WIP size itu, dan barcode-nya.</li>
            <li>
              Kotak <b>redup</b> = WIP size itu habis, belum bisa diisi. Kotak hijau dengan ✓ = size itu sudah full.
            </li>
          </List>
        </>
      ),
    },
    {
      id: 'mode',
      label: 'Mode scan',
      spot: 'mode',
      body: (
        <>
          <p className="mb-2 text-[12.5px] text-mute">Tombol <b>Set | TOP | BOTTOM</b> di sisi kanan kotak scan. Hanya muncul kalau satu barcode dipakai beberapa WS dalam PO yang sama, misalnya TOP & BOTTOM satu set.</p>
          <Rows
            rows={[
              ['Set', <>Sekali scan = <b>+1 ke semua WS</b> sekaligus. Semua WS harus <b>belum full</b> dan <b>masih ada saldo WIP</b>; kalau salah satu tidak bisa, scan ditolak dan <b>tidak ada yang tersimpan</b>.</>],
              ['TOP / BOTTOM', <>Sekali scan = +1 ke WS itu saja. Baris WS lain diredupkan. Dipakai kalau barang datang terpisah atau salah satu WS sudah full.</>],
            ]}
          />
          <List>
            <li>Mode kembali ke <b>Set</b> setiap ganti PO.</li>
          </List>
        </>
      ),
    },
    {
      id: 'footer',
      label: 'Koneksi & layar penuh',
      spot: 'footer',
      body: (
        <Rows
          rows={[
            [<><Dot c="#2f9e84" />Terhubung</>, 'Server bisa dihubungi, scan tersimpan normal.'],
            [<><Dot c="#d65f69" />Terputus</>, 'Server tidak bisa dihubungi. Scan tidak tersimpan, cek jaringan / WiFi.'],
            ['Layar penuh', 'Menyembunyikan address bar dan tab browser (tidak tersedia di iPad / iPhone).'],
          ]}
        />
      ),
    },
    {
      id: 'faq',
      label: 'Tips & FAQ',
      body: (
        <dl className="space-y-2 leading-relaxed">
          <div>
            <dt className="font-semibold text-pri">Salah input / salah karton?</dt>
            <dd>Minta leader membatalkan lewat menu <b>Undo</b>. Operator tidak bisa menghapus input sendiri.</dd>
          </div>
          <div>
            <dt className="font-semibold text-pri">Muncul "Saldo WIP item ini habis"?</dt>
            <dd>Output packing untuk size itu sudah habis diinput. Tunggu output berikutnya, atau hubungi leader (bisa transfer saldo dari line lain).</dd>
          </div>
          <div>
            <dt className="font-semibold text-pri">Muncul "Barcode tidak dikenal"?</dt>
            <dd>Barcode tidak ada di packing list PO line ini. Cek pcs-nya, atau tanyakan ke leader / PPIC.</dd>
          </div>
          <div>
            <dt className="font-semibold text-pri">Tidak ada bunyi?</dt>
            <dd>Cek volume tablet dan pastikan tidak mode senyap. Sentuh layar sekali setelah membuka halaman.</dd>
          </div>
        </dl>
      ),
    },
  ],
}
