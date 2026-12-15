"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";

import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";
import {
  apiFetch,
  ApiError,
  type KriteriaOut,
  type LabelSPK,
  type PredictResponse,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const CLASS_ORDER: readonly LabelSPK[] = ["Utama", "Cadangan", "Skip"];

const SARAN_OPERASIONAL: Record<LabelSPK, string> = {
  Utama:
    "Penawaran ini layak dijadikan pemasok utama. Harga, syarat beli, kualitas retur, dan ketersediaan stok dinilai sangat mendukung operasional harian UMKM.",
  Cadangan:
    "Penawaran ini layak disimpan sebagai pemasok cadangan. Gunakan saat pemasok utama sedang kosong atau coba negosiasikan harga/minimal belinya.",
  Skip:
    "Penawaran ini kurang menguntungkan dibanding alternatif lain. Disarankan tidak dipilih kecuali ada perbaikan syarat yang signifikan.",
};

const PROB_BAR_COLORS: Record<LabelSPK, string> = {
  Utama: "bg-[#14532D]",
  Cadangan: "bg-[#B45309]",
  Skip: "bg-[#991B1B]",
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Terjadi kesalahan. Silakan coba kembali.";
}

function buildDefaultValues(list: KriteriaOut[]): Record<string, number> {
  const next: Record<string, number> = {};
  for (const item of list) {
    next[item.kode_kriteria] = 3;
  }
  return next;
}

export default function PrediksiPage() {
  const { user, loading: authLoading } = useAuth();

  const [kriteria, setKriteria] = useState<KriteriaOut[]>([]);
  const [values, setValues] = useState<Record<string, number>>({});
  const [loadingKriteria, setLoadingKriteria] = useState(true);
  const [predicting, setPredicting] = useState(false);
  const [result, setResult] = useState<PredictResponse | null>(null);
  const [error, setError] = useState("");
  const [staleModelError, setStaleModelError] = useState(false);

  const loadKriteriaAktif = useCallback(async () => {
    setLoadingKriteria(true);
    setError("");
    setStaleModelError(false);
    try {
      const data = await apiFetch<KriteriaOut[]>(
        "/api/kriteria?active_only=true",
        {
          method: "GET",
        }
      );
      setKriteria(data);
      setValues(buildDefaultValues(data));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingKriteria(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    if (!user) {
      setLoadingKriteria(false);
      return;
    }
    void loadKriteriaAktif();
  }, [authLoading, user, loadKriteriaAktif]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kriteria.length === 0 || predicting) {
      return;
    }

    setPredicting(true);
    setError("");
    setStaleModelError(false);

    const payloadValues: Record<string, number> = {};
    for (const k of kriteria) {
      payloadValues[k.kode_kriteria] = values[k.kode_kriteria] ?? 3;
    }

    try {
      const res = await apiFetch<PredictResponse>("/api/ml/predict", {
        method: "POST",
        body: JSON.stringify({
          nilai_kriteria: payloadValues,
        }),
      });
      setResult(res);
    } catch (err) {
      setResult(null);
      if (err instanceof ApiError && (err.status === 409 || err.status === 400)) {
        setStaleModelError(true);
      }
      setError(getErrorMessage(err));
    } finally {
      setPredicting(false);
    }
  }

  function handleReset() {
    setValues(buildDefaultValues(kriteria));
    setResult(null);
    setError("");
    setStaleModelError(false);
  }

  return (
    <AppShell
      title="Mode Pengguna: Cek Kelayakan Supplier"
      subtitle="Pilih kondisi penawaran pada tiap kriteria tanpa mengisi bobot. Model ML aktif akan langsung memberi rekomendasi."
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[10px] border border-[#FECACA] bg-[#FEE2E2] p-4 text-sm text-[#7F1D1D]"
        >
          <p className="font-medium">{error}</p>
          {staleModelError && user?.role === "admin" && (
            <Link
              href="/evaluasi-ml"
              className="mt-3 inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#7F1D1D] px-4 text-sm font-medium text-white transition-colors hover:bg-[#641616]"
            >
              Buka Evaluasi ML untuk Latih Ulang
            </Link>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Kolom Kiri: Form Kriteria Dinamis Tanpa Bobot */}
        <section className="rounded-[10px] border border-[#E5E0D8] bg-white p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-[#1C1917]">
            Penilaian Penawaran Baru
          </h2>
          <p className="mt-1 text-sm text-[#57534E]">
            Pilih keterangan yang paling sesuai dengan penawaran supplier atau
            sales. Tidak ada input bobot di sini.
          </p>

          {loadingKriteria ? (
            <p className="mt-6 text-sm text-[#57534E]">
              Memuat kriteria penilaian aktif...
            </p>
          ) : kriteria.length === 0 ? (
            <div className="mt-6 rounded-[8px] border border-dashed border-[#78716C] bg-[#FAF9F6] p-5 text-sm text-[#57534E]">
              Belum ada kriteria aktif. Tambahkan kriteria atau impor dataset
              terlebih dahulu.
            </div>
          ) : (
            <form
              onSubmit={(event) => void handleSubmit(event)}
              className="mt-5 space-y-4"
            >
              {kriteria.map((k) => {
                const sortedScale = [...k.skala_list].sort(
                  (a, b) => a.nilai_skala - b.nilai_skala
                );
                const selectId = `pred-${k.kode_kriteria}`;

                return (
                  <div key={k.id_kriteria}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <label
                        htmlFor={selectId}
                        className="text-sm font-medium text-[#1C1917]"
                      >
                        <span className="font-mono-num font-semibold text-[#1E4D3B]">
                          {k.kode_kriteria}
                        </span>{" "}
                        {k.nama_kriteria}
                      </label>
                      <span className="shrink-0 text-xs text-[#57534E]">
                        Skala 1-5
                      </span>
                    </div>

                    <select
                      id={selectId}
                      value={values[k.kode_kriteria] ?? 3}
                      onChange={(event) =>
                        setValues((prev) => ({
                          ...prev,
                          [k.kode_kriteria]: Number(event.target.value),
                        }))
                      }
                      className="min-h-[48px] w-full rounded-[8px] border border-[#78716C] bg-white px-3.5 text-base text-[#1C1917]"
                    >
                      {sortedScale.length > 0
                        ? sortedScale.map((s) => (
                            <option key={s.id_skala} value={s.nilai_skala}>
                              {`${s.nilai_skala}: ${s.keterangan}`}
                            </option>
                          ))
                        : [1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                              {`${n}: Nilai ${n}`}
                            </option>
                          ))}
                    </select>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={predicting}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-[8px] bg-[#1E4D3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#163A2C] disabled:opacity-60"
                >
                  {predicting ? "Memprediksi..." : "Prediksi Kelayakan"}
                </button>

                <button
                  type="button"
                  onClick={handleReset}
                  disabled={predicting}
                  className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] border border-[#78716C] bg-white px-4 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE8] disabled:opacity-60"
                >
                  Reset
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Kolom Kanan: Kartu Hasil Prediksi Sticky */}
        <div className="lg:col-span-5">
          <section
            aria-live="polite"
            className="sticky top-6 rounded-[10px] border border-[#E5E0D8] bg-white p-6"
          >
            <h2 className="text-base font-semibold text-[#1C1917]">
              Hasil Rekomendasi
            </h2>

            {!result ? (
              <div className="mt-4 rounded-[8px] border border-dashed border-[#78716C] bg-[#FAF9F6] p-5 text-sm text-[#57534E]">
                <p className="font-medium text-[#1C1917]">
                  Belum ada prediksi dijalankan.
                </p>
                <p className="mt-1.5 leading-6">
                  Pilih kondisi penawaran pada tiap kriteria di formulir kiri,
                  lalu tekan Prediksi Kelayakan untuk melihat keputusan model ML
                  aktif.
                </p>
              </div>
            ) : (
              <div className="mt-4 space-y-5">
                <div className="rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] p-5 text-center">
                  <p className="text-xs font-medium text-[#57534E]">
                    Keputusan prediksi
                  </p>
                  <div className="mt-2 flex justify-center">
                    <StatusBadge
                      status={result.label_prediksi}
                      className="px-4 py-1.5 text-base"
                    />
                  </div>
                  <p className="mt-3 text-sm leading-6 text-[#57534E]">
                    {SARAN_OPERASIONAL[result.label_prediksi]}
                  </p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-[#1C1917]">
                    Probabilitas per kelas
                  </h3>
                  <div className="mt-3 space-y-3">
                    {CLASS_ORDER.map((cls) => {
                      const raw = result.probabilitas[cls] ?? 0;
                      const pct = Math.max(
                        0,
                        Math.min(100, Number((raw * 100).toFixed(1)))
                      );
                      return (
                        <div key={cls}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="font-medium text-[#1C1917]">
                              {cls}
                            </span>
                            <span className="font-mono-num font-semibold text-[#1C1917]">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                          <div
                            role="progressbar"
                            aria-label={`Probabilitas ${cls}`}
                            aria-valuenow={pct}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            className="h-2.5 w-full overflow-hidden rounded-[4px] bg-[#EFECE5]"
                          >
                            <div
                              className={`h-full rounded-[4px] transition-all ${PROB_BAR_COLORS[cls]}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[#E5E0D8] pt-3 text-xs text-[#57534E]">
                  <p>
                    Model aktif:{" "}
                    <strong className="font-mono-num font-semibold text-[#1C1917]">
                      {result.model_aktif} (Split {result.split_ratio})
                    </strong>
                  </p>
                  <p>
                    Kriteria dinilai:{" "}
                    <span className="font-mono-num text-[#1C1917]">
                      {result.feature_codes.join(", ")}
                    </span>
                  </p>
                  <p>
                    Profil skor:{" "}
                    <span className="font-mono-num text-[#1C1917]">
                      {result.feature_codes
                        .map((c) => `${c}=${values[c] ?? "-"}`)
                        .join(" ")}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </AppShell>
  );
}
