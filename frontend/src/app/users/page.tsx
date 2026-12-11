
import AppShell from "@/components/AppShell";

export default function UsersPage() {
  return (
    <AppShell
      title="Manajemen User"
      subtitle="Pengelolaan akun dan hak akses pengguna"
      allowedRoles={["admin"]}
    >
      <section className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-[#1C1917]">
            Manajemen User
          </h1>

          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#57534E]">
            Kelola akun pengguna, informasi profil, dan hak akses
            berdasarkan role dalam sistem SiPasok.
          </p>
        </div>

        <button
          type="button"
          disabled
          title="Fitur akan diaktifkan setelah API backend tersedia"
          className="cursor-not-allowed rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white opacity-60"
        >
          + Tambah Pengguna
        </button>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Total Pengguna</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Admin</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Penilai & Pimpinan</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">—</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white">
        <div className="border-b border-[#E5E0D8] p-5">
          <h2 className="font-bold text-[#1C1917]">
            Daftar Pengguna
          </h2>

          <p className="mt-1 text-sm text-[#78716C]">
            Informasi akun yang terdaftar dalam sistem.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-[#F3EFE8] text-xs uppercase tracking-wide text-[#57534E]">
              <tr>
                <th className="px-5 py-4">No.</th>
                <th className="px-5 py-4">Username</th>
                <th className="px-5 py-4">Nama Lengkap</th>
                <th className="px-5 py-4">Role</th>
                <th className="px-5 py-4">Tanggal Dibuat</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-12 text-center text-sm text-[#78716C]"
                >
                  Data pengguna akan ditampilkan setelah API
                  manajemen user tersedia.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-[#E5E0D8] bg-white p-5">
        <h2 className="font-bold text-[#1C1917]">
          Keterangan Hak Akses
        </h2>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-lg bg-[#F3EFE8] p-4">
            <p className="font-semibold text-[#1C1917]">Admin</p>
            <p className="mt-2 text-sm leading-6 text-[#57534E]">
              Mengelola pengguna, kriteria, supplier, dan proses
              perhitungan SPK.
            </p>
          </div>

          <div className="rounded-lg bg-[#F3EFE8] p-4">
            <p className="font-semibold text-[#1C1917]">Penilai</p>
            <p className="mt-2 text-sm leading-6 text-[#57534E]">
              Mengelola penilaian supplier dan menjalankan
              perhitungan SPK.
            </p>
          </div>

          <div className="rounded-lg bg-[#F3EFE8] p-4">
            <p className="font-semibold text-[#1C1917]">Pimpinan</p>
            <p className="mt-2 text-sm leading-6 text-[#57534E]">
              Melihat hasil SPK dan mengevaluasi performa model
              Machine Learning.
            </p>
          </div>
        </div>
      </section>
    </AppShell>
  );
}
