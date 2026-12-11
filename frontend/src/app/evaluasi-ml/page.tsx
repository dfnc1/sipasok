
import AppShell from "@/components/AppShell";

export default function EvaluasiMlPage() {
  return (
    <AppShell
      title="Evaluasi Model ML"
      subtitle="Evaluasi performa model machine learning"
      allowedRoles={["admin", "pimpinan"]}
    >
      <section className="mb-8">
        <h1 className="text-2xl font-bold text-[#1C1917]">
          Evaluasi Model Machine Learning
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#57534E]">
          Pantau performa model dalam memprediksi keputusan supplier
          berdasarkan hasil penilaian dan keputusan manual.
        </p>
      </section>

      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Akurasi", value: "—" },
          { label: "Precision Macro", value: "—" },
          { label: "Recall Macro", value: "—" },
          { label: "F1-Score Macro", value: "—" },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl border border-[#E5E0D8] bg-white p-5"
          >
            <p className="text-sm text-[#78716C]">{metric.label}</p>
            <p className="mt-3 text-2xl font-bold text-[#1C1917]">
              {metric.value}
            </p>
          </div>
        ))}
      </section>

      <section className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <h2 className="font-bold text-[#1C1917]">
            Confusion Matrix
          </h2>

          <p className="mt-2 text-sm text-[#78716C]">
            Perbandingan hasil prediksi model dengan label aktual.
          </p>

          <div className="mt-6 flex min-h-40 items-center justify-center rounded-lg bg-[#F3EFE8] p-5 text-center">
            <p className="text-sm text-[#78716C]">
              Visualisasi confusion matrix akan ditampilkan
              setelah evaluasi model tersedia.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <h2 className="font-bold text-[#1C1917]">
            Perbandingan Keputusan
          </h2>

          <p className="mt-2 text-sm text-[#78716C]">
            Tingkat kesesuaian prediksi model dengan keputusan manual.
          </p>

          <div className="mt-6 flex min-h-40 items-center justify-center rounded-lg bg-[#F3EFE8] p-5 text-center">
            <p className="text-sm text-[#78716C]">
              Grafik perbandingan akan ditampilkan setelah data
              evaluasi tersedia.
            </p>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white">
        <div className="border-b border-[#E5E0D8] p-5">
          <h2 className="font-bold text-[#1C1917]">
            Riwayat Evaluasi Model
          </h2>

          <p className="mt-1 text-sm text-[#78716C]">
            Riwayat pelatihan dan evaluasi model yang tersimpan.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-[#F3EFE8] text-xs uppercase tracking-wide text-[#57534E]">
              <tr>
                <th className="px-5 py-4">Nama Model</th>
                <th className="px-5 py-4">Split Ratio</th>
                <th className="px-5 py-4">Akurasi</th>
                <th className="px-5 py-4">F1-Score</th>
                <th className="px-5 py-4">Tanggal Evaluasi</th>
                <th className="px-5 py-4">Status</th>
              </tr>
            </thead>

            <tbody>
              <tr>
                <td
                  colSpan={6}
                  className="px-5 py-12 text-center text-sm text-[#78716C]"
                >
                  Riwayat evaluasi belum tersedia.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <p className="mt-4 text-xs leading-5 text-[#78716C]">
        Catatan: metrik evaluasi akan berasal dari hasil evaluasi
        model yang disimpan oleh backend Machine Learning.
      </p>
    </AppShell>
  );
}
