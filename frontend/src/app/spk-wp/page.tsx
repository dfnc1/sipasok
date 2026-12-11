
import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";

export default function SpkWpPage() {
  return (
    <AppShell
      title="Hasil SPK Weighted Product"
      subtitle="Perhitungan dan perangkingan alternatif supplier"
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      <section className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#1C1917]">
            Hasil SPK Weighted Product
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#57534E]">
            Hasil perhitungan dan perangkingan alternatif supplier
            berdasarkan kriteria dan bobot penilaian.
          </p>
        </div>

        <button
          type="button"
          disabled
          title="Fitur akan diaktifkan setelah API backend tersedia"
          className="cursor-not-allowed rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white opacity-60"
        >
          Hitung Ulang WP
        </button>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Total Alternatif</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Rekomendasi Utama</p>
          <p className="mt-2 text-2xl font-bold text-[#166534]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Terakhir Dihitung</p>
          <p className="mt-2 text-base font-bold text-[#1C1917]">—</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white">
        <div className="border-b border-[#E5E0D8] p-5">
          <h2 className="font-bold text-[#1C1917]">
            Peringkat Alternatif Supplier
          </h2>

          <p className="mt-1 text-sm text-[#78716C]">
            Urutan alternatif berdasarkan nilai preferensi Vektor V.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-[#F3EFE8] text-xs uppercase tracking-wide text-[#57534E]">
              <tr>
                <th className="px-5 py-4">Peringkat</th>
                <th className="px-5 py-4">Kode Tawaran</th>
                <th className="px-5 py-4">UMKM Asal</th>
                <th className="px-5 py-4">Barang</th>
                <th className="px-5 py-4">Vektor S</th>
                <th className="px-5 py-4">Vektor V</th>
                <th className="px-5 py-4">Rekomendasi</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td
                  colSpan={7}
                  className="px-5 py-12 text-center text-sm text-[#78716C]"
                >
                  Hasil perhitungan belum tersedia. Data akan
                  ditampilkan setelah backend SPK WP terintegrasi.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-[#E5E0D8] bg-white p-5">
        <h2 className="font-bold text-[#1C1917]">
          Keterangan Label Rekomendasi
        </h2>

        <div className="mt-4 flex flex-wrap gap-3">
          <div className="flex items-center gap-2">
            <StatusBadge status="Utama" />
            <span className="text-xs text-[#57534E]">
              Prioritas utama
            </span>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge status="Cadangan" />
            <span className="text-xs text-[#57534E]">
              Alternatif cadangan
            </span>
          </div>

          <div className="flex items-center gap-2">
            <StatusBadge status="Skip" />
            <span className="text-xs text-[#57534E]">
              Tidak menjadi prioritas
            </span>
          </div>
        </div>
      </section>

      <p className="mt-4 text-xs leading-5 text-[#78716C]">
        Catatan: hasil rekomendasi akan mengikuti aturan pelabelan
        dan hasil perhitungan yang ditetapkan pada backend.
      </p>
    </AppShell>
  );
}
