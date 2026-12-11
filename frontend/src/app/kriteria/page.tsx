
import AppShell from "@/components/AppShell";

export default function KriteriaPage() {
  return (
    <AppShell
      title="Kriteria & Bobot"
      subtitle="Pengaturan kriteria penilaian supplier"
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      <section className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#1C1917]">
            Kriteria & Bobot
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#57534E]">
            Kelola kriteria, jenis benefit atau cost, bobot
            kepentingan, serta skala penilaian supplier.
          </p>
        </div>

        <button
          type="button"
          disabled
          title="Fitur akan diaktifkan setelah API backend tersedia"
          className="cursor-not-allowed rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white opacity-60"
        >
          + Tambah Kriteria
        </button>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Total Kriteria</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Benefit</p>
          <p className="mt-2 text-2xl font-bold text-[#166534]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Cost</p>
          <p className="mt-2 text-2xl font-bold text-[#92400E]">—</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white">
        <div className="border-b border-[#E5E0D8] p-5">
          <h2 className="font-bold text-[#1C1917]">
            Daftar Kriteria Penilaian
          </h2>

          <p className="mt-1 text-sm text-[#78716C]">
            Bobot dan skala penilaian yang digunakan dalam metode WP.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-left text-sm">
            <thead className="bg-[#F3EFE8] text-xs uppercase tracking-wide text-[#57534E]">
              <tr>
                <th className="px-5 py-4">Kode</th>
                <th className="px-5 py-4">Nama Kriteria</th>
                <th className="px-5 py-4">Jenis</th>
                <th className="px-5 py-4">Bobot</th>
                <th className="px-5 py-4">Justifikasi</th>
                <th className="px-5 py-4">Status</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-12 text-center text-sm text-[#78716C]"
                >
                  Data kriteria akan ditampilkan setelah API backend
                  tersedia.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-[#E5E0D8] bg-white p-5">
        <h2 className="font-bold text-[#1C1917]">
          Informasi Metode Weighted Product
        </h2>

        <p className="mt-2 text-sm leading-7 text-[#57534E]">
          Metode Weighted Product menggunakan perkalian nilai
          kriteria yang dipangkatkan dengan bobot ternormalisasi.
          Kriteria benefit menggunakan pangkat positif, sedangkan
          kriteria cost menggunakan pangkat negatif.
        </p>

        <div className="mt-4 overflow-x-auto rounded-lg bg-[#F3EFE8] p-4 text-center">
          <p className="font-mono text-sm text-[#1E4D3B]">
            Sᵢ = ∏ (Xᵢⱼ ^ Wⱼ)
          </p>
          <p className="mt-2 text-xs text-[#78716C]">
            Vektor S dengan bobot yang telah disesuaikan menurut
            jenis kriteria.
          </p>
        </div>
      </section>

      <p className="mt-4 text-xs leading-5 text-[#78716C]">
        Informasi: pengelolaan kriteria dan skala penilaian akan
        diaktifkan setelah endpoint backend tersedia.
      </p>
    </AppShell>
  );
}
