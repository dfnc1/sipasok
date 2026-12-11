
import AppShell from "@/components/AppShell";

export default function SupplierPage() {
  return (
    <AppShell
      title="Data Supplier"
      subtitle="Kelola alternatif supplier dan penawaran bahan baku"
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      <section className="mb-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold text-[#1C1917]">
              Data Supplier
            </h1>

            <p className="mt-2 text-sm leading-6 text-[#57534E]">
              Daftar alternatif penawaran supplier yang digunakan
              dalam proses penilaian dan pemilihan supplier.
            </p>
          </div>

          <button
            type="button"
            disabled
            title="Fitur akan diaktifkan setelah API backend tersedia"
            className="cursor-not-allowed rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white opacity-60"
          >
            + Tambah Supplier
          </button>
        </div>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Total Alternatif</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Sudah Dinilai</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Belum Dinilai</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white">
        <div className="border-b border-[#E5E0D8] p-5">
          <h2 className="font-bold text-[#1C1917]">
            Daftar Alternatif Supplier
          </h2>

          <p className="mt-1 text-sm text-[#78716C]">
            Data penawaran yang terdaftar dalam sistem.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[750px] text-left text-sm">
            <thead className="bg-[#F3EFE8] text-xs uppercase tracking-wide text-[#57534E]">
              <tr>
                <th className="px-5 py-4">No.</th>
                <th className="px-5 py-4">Kode Tawaran</th>
                <th className="px-5 py-4">UMKM Asal</th>
                <th className="px-5 py-4">Barang</th>
                <th className="px-5 py-4">Kode Supplier</th>
                <th className="px-5 py-4">Catatan</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-12 text-center text-sm text-[#78716C]"
                >
                  Data supplier akan ditampilkan setelah API backend
                  tersedia.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <p className="mt-4 text-xs leading-5 text-[#78716C]">
        Informasi: tampilan ini merupakan kerangka awal. Data dan
        fitur pengelolaan akan dihubungkan ke backend pada tahap
        integrasi.
      </p>
    </AppShell>
  );
}
