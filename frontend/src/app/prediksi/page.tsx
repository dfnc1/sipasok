
"use client";

import { useState } from "react";

import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";

export default function PrediksiPage() {
  const [form, setForm] = useState({
    nim: "",
    kodeSupplier: "",
    barang: "",
  });

  const [errorMessage, setErrorMessage] = useState("");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage(
      "Fitur prediksi belum dapat dijalankan karena endpoint backend Machine Learning belum tersedia."
    );
  }

  return (
    <AppShell
      title="Prediksi Supplier"
      subtitle="Simulasi prediksi keputusan supplier"
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      <section className="mb-8">
        <h1 className="text-2xl font-bold text-[#1C1917]">
          Prediksi Supplier
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#57534E]">
          Gunakan model Machine Learning untuk membantu
          memperkirakan keputusan terhadap penawaran supplier.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_0.9fr]">
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1C1917]">
            Formulir Simulasi Prediksi
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#78716C]">
            Masukkan identitas dan informasi supplier untuk
            menjalankan simulasi.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="nim"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                NIM
              </label>

              <input
                id="nim"
                type="text"
                value={form.nim}
                onChange={(event) =>
                  setForm({ ...form, nim: event.target.value })
                }
                placeholder="Masukkan NIM"
                required
                className="w-full rounded-lg border border-[#E5E0D8] px-4 py-3 text-sm outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/10"
              />
            </div>

            <div>
              <label
                htmlFor="kodeSupplier"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                Kode Supplier
              </label>

              <input
                id="kodeSupplier"
                type="text"
                value={form.kodeSupplier}
                onChange={(event) =>
                  setForm({ ...form, kodeSupplier: event.target.value })
                }
                placeholder="Masukkan kode supplier"
                required
                className="w-full rounded-lg border border-[#E5E0D8] px-4 py-3 text-sm outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/10"
              />
            </div>

            <div>
              <label
                htmlFor="barang"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                Nama Barang
              </label>

              <input
                id="barang"
                type="text"
                value={form.barang}
                onChange={(event) =>
                  setForm({ ...form, barang: event.target.value })
                }
                placeholder="Masukkan nama barang"
                required
                className="w-full rounded-lg border border-[#E5E0D8] px-4 py-3 text-sm outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/10"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-[#FDE68A] bg-[#FEF3C7] p-3 text-sm leading-6 text-[#92400E]"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              className="w-full rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#163A2C]"
            >
              Jalankan Prediksi
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-6">
          <h2 className="text-lg font-bold text-[#1C1917]">
            Hasil Prediksi
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#78716C]">
            Hasil klasifikasi model akan ditampilkan di bagian ini.
          </p>

          <div className="mt-6 flex min-h-64 flex-col items-center justify-center rounded-xl bg-[#F3EFE8] p-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-2xl text-[#1E4D3B]">
              ?
            </div>

            <p className="mt-4 font-semibold text-[#1C1917]">
              Belum Ada Hasil Prediksi
            </p>

            <p className="mt-2 max-w-xs text-sm leading-6 text-[#78716C]">
              Hasil prediksi akan muncul setelah model Machine
              Learning berhasil dihubungkan.
            </p>
          </div>

          <div className="mt-5 border-t border-[#E5E0D8] pt-5">
            <p className="mb-3 text-sm font-semibold text-[#1C1917]">
              Label Keputusan
            </p>

            <div className="flex flex-wrap gap-2">
              <StatusBadge status="Utama" />
              <StatusBadge status="Cadangan" />
              <StatusBadge status="Skip" />
            </div>
          </div>
        </div>
      </section>

      <p className="mt-5 text-xs leading-5 text-[#78716C]">
        Catatan: formulir ini masih berupa kerangka tampilan.
        Hasil prediksi sebenarnya harus berasal dari model Machine
        Learning di backend, bukan data simulasi buatan frontend.
      </p>
    </AppShell>
  );
}
