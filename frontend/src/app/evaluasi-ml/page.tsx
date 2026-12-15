"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";
import { apiFetch, ApiError, type LabelSPK } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface ClassMetricItem {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

interface EvaluasiModelItem {
  id_evaluasi: number;
  nama_model: string;
  split_ratio: string;
  random_state: number;
  akurasi: number;
  precision_macro: number;
  recall_macro: number;
  f1_macro: number;
  per_class_metrics: Record<string, ClassMetricItem>;
  confusion_matrix: number[][];
  classes: string[];
  akurasi_vs_manual: number | null;
  manual_count: number;
  feature_codes: string[];
  is_active_model: boolean;
  trained_at: string;
}

interface ManualComparisonItem {
  kode_tawaran: string;
  umkm_asal: string | null;
  barang: string;
  label_spk: string;
  keputusan_manual: string;
  prediksi_model: string;
  cocok: boolean;
}

interface EvaluasiListPayload {
  active_model: EvaluasiModelItem | null;
  items: EvaluasiModelItem[];
  manual_comparison: ManualComparisonItem[];
  manual_match_count: number;
  manual_total_count: number;
  manual_accuracy: number | null;
}

interface SimulasiNIMModelItem {
  nama_model: string;
  akurasi: number;
  precision_macro: number;
  recall_macro: number;
  f1_macro: number;
  per_class_metrics: Record<string, ClassMetricItem>;
  confusion_matrix: number[][];
  classes: string[];
}

interface SimulasiNIMPayload {
  nim_last4: string;
  random_state: number;
  split_ratio: string;
  train_size: number;
  test_size: number;
  feature_codes: string[];
  models: SimulasiNIMModelItem[];
}

type ActiveTab = "utama" | "nim";

const DEFAULT_CLASSES: readonly LabelSPK[] = ["Utama", "Cadangan", "Skip"];

function isLabelSPK(value: string): value is LabelSPK {
  return value === "Utama" || value === "Cadangan" || value === "Skip";
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Terjadi kesalahan. Silakan coba kembali.";
}

function formatPercent(value: number, digits = 2): string {
  return `${(value * 100).toFixed(digits)}%`;
}

function renderLabelBadge(value: string) {
  if (isLabelSPK(value)) {
    return <StatusBadge status={value} />;
  }
  return (
    <span className="inline-flex items-center rounded-[6px] bg-[#F3EFE8] px-2.5 py-1 text-xs font-medium text-[#57534E]">
      {value || "-"}
    </span>
  );
}

interface ConfusionMatrixCardProps {
  title: string;
  classes: string[];
  matrix: number[][];
}

function ConfusionMatrixCard({
  title,
  classes,
  matrix,
}: ConfusionMatrixCardProps) {
  const captionId = useId();
  const displayClasses =
    classes.length > 0 ? classes : [...DEFAULT_CLASSES];

  return (
    <section className="rounded-[10px] border border-[#E5E0D8] bg-white p-5">
      <h2 className="text-base font-semibold text-[#1C1917]">{title}</h2>
      <p className="mt-1 text-xs text-[#57534E]">
        Baris = Aktual (SPK), Kolom = Prediksi Model
      </p>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-scroll mt-3 overflow-x-auto rounded-[8px] border border-[#E5E0D8]"
      >
        <table className="ledger-table w-full border-collapse text-center text-sm">
          <caption id={captionId} className="sr-only">
            {title}
          </caption>
          <thead>
            <tr className="border-b border-[#E5E0D8] bg-[#F3EFE8] text-xs font-semibold text-[#57534E]">
              <th
                scope="col"
                className="whitespace-nowrap border-r border-[#E5E0D8] px-3 py-2.5 text-left"
              >
                Aktual \ Pred
              </th>
              {displayClasses.map((cls) => (
                <th
                  key={cls}
                  scope="col"
                  className="whitespace-nowrap px-3 py-2.5 text-center"
                >
                  {cls}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E5E0D8]">
            {displayClasses.map((rowLabel, rowIdx) => (
              <tr key={rowLabel}>
                <th
                  scope="row"
                  className="whitespace-nowrap border-r border-[#E5E0D8] bg-[#FAF9F6] px-3 py-2.5 text-left text-xs font-semibold text-[#1C1917]"
                >
                  {rowLabel}
                </th>
                {displayClasses.map((colLabel, colIdx) => {
                  const val = matrix[rowIdx]?.[colIdx] ?? 0;
                  let cellClass = "bg-white text-[#57534E]";
                  if (rowIdx === colIdx) {
                    cellClass = "bg-[#DCFCE7] font-bold text-[#14532D]";
                  } else if (val > 0) {
                    cellClass = "bg-[#FEE2E2] font-semibold text-[#7F1D1D]";
                  }
                  return (
                    <td
                      key={`${rowLabel}-${colLabel}`}
                      className={`px-3 py-2.5 font-mono-num ${cellClass}`}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function EvaluasiMlPage() {
  const { user, loading: authLoading } = useAuth();
  const canView = user?.role === "admin" || user?.role === "pimpinan";
  const isAdmin = user?.role === "admin";

  const compareCaptionId = useId();
  const metricCaptionId = useId();
  const manualCaptionId = useId();
  const nimHintId = useId();

  const [tab, setTab] = useState<ActiveTab>("utama");
  const [data, setData] = useState<EvaluasiListPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [training, setTraining] = useState(false);
  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // State tab simulasi NIM
  const [nimInput, setNimInput] = useState("0123");
  const [runningNim, setRunningNim] = useState(false);
  const [nimResult, setNimResult] = useState<SimulasiNIMPayload | null>(null);
  const [nimError, setNimError] = useState("");

  const loadEvaluasi = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<EvaluasiListPayload>("/api/ml/evaluasi", {
        method: "GET",
      });
      setData(res);
      setSelectedId((prev) => {
        const latest = res.items.slice(0, 4);
        if (prev !== null && latest.some((item) => item.id_evaluasi === prev)) {
          return prev;
        }
        return res.active_model?.id_evaluasi ?? latest[0]?.id_evaluasi ?? null;
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) {
      return;
    }
    if (!canView) {
      setLoading(false);
      return;
    }
    void loadEvaluasi();
  }, [authLoading, canView, loadEvaluasi]);

  async function handleTrainModels() {
    if (!isAdmin || training) {
      return;
    }
    setTraining(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<EvaluasiListPayload>("/api/ml/train", {
        method: "POST",
        body: JSON.stringify({ random_state: 42 }),
      });
      setData(res);
      setSelectedId(
        res.active_model?.id_evaluasi ?? res.items[0]?.id_evaluasi ?? null
      );
      const activeText = res.active_model
        ? `${res.active_model.nama_model} (Split ${res.active_model.split_ratio})`
        : "model terbaik";
      setNotice(
        `Pelatihan selesai. Model aktif otomatis ditetapkan ke ${activeText}.`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setTraining(false);
    }
  }

  async function handleSetActive(ev: EvaluasiModelItem) {
    if (!isAdmin || switchingId !== null) {
      return;
    }
    setSwitchingId(ev.id_evaluasi);
    setError("");
    setNotice("");
    try {
      await apiFetch<EvaluasiModelItem>(`/api/ml/active/${ev.id_evaluasi}`, {
        method: "POST",
      });
      await loadEvaluasi();
      setSelectedId(ev.id_evaluasi);
      setNotice(
        `Model aktif diubah ke ${ev.nama_model} (Split ${ev.split_ratio}).`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSwitchingId(null);
    }
  }

  async function handleRunSimulasiNim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nimInput.length !== 4 || runningNim) {
      return;
    }
    setRunningNim(true);
    setNimError("");
    try {
      const res = await apiFetch<SimulasiNIMPayload>("/api/ml/simulasi-nim", {
        method: "POST",
        body: JSON.stringify({ nim_last4: nimInput }),
      });
      setNimResult(res);
    } catch (err) {
      setNimError(getErrorMessage(err));
    } finally {
      setRunningNim(false);
    }
  }

  const latestFour = useMemo(
    () => (data?.items ?? []).slice(0, 4),
    [data]
  );

  const activeModel = data?.active_model ?? null;

  const selectedModel = useMemo<EvaluasiModelItem | null>(() => {
    if (latestFour.length === 0) {
      return activeModel;
    }
    return (
      latestFour.find((item) => item.id_evaluasi === selectedId) ??
      activeModel ??
      latestFour[0]
    );
  }, [latestFour, selectedId, activeModel]);

  const manualTotal = data?.manual_total_count ?? 0;
  const manualMatch = data?.manual_match_count ?? 0;
  const manualPercent =
    data?.manual_accuracy !== null && data?.manual_accuracy !== undefined
      ? (data.manual_accuracy * 100).toFixed(1)
      : manualTotal > 0
        ? ((manualMatch / manualTotal) * 100).toFixed(1)
        : "0.0";

  return (
    <AppShell
      title="Evaluasi Model Machine Learning"
      subtitle="Perbandingan MLP Backpropagation vs Decision Tree (70:30 & 80:20), Confusion Matrix, evaluasi vs keputusan manual, dan Simulasi NIM."
      allowedRoles={["admin", "pimpinan"]}
    >
      {/* Baris Switch Mode & Aksi Latih */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Mode evaluasi machine learning"
          className="inline-flex flex-wrap rounded-[8px] border border-[#78716C] bg-white p-1"
        >
          <button
            type="button"
            aria-pressed={tab === "utama"}
            onClick={() => setTab("utama")}
            className={`min-h-[44px] rounded-[6px] px-4 text-sm font-semibold transition-colors ${
              tab === "utama"
                ? "bg-[#1E4D3B] text-white"
                : "text-[#1C1917] hover:bg-[#F3EFE8]"
            }`}
          >
            Perbandingan 2 Model &amp; Manual
          </button>

          <button
            type="button"
            aria-pressed={tab === "nim"}
            onClick={() => setTab("nim")}
            className={`min-h-[44px] rounded-[6px] px-4 text-sm font-semibold transition-colors ${
              tab === "nim"
                ? "bg-[#1E4D3B] text-white"
                : "text-[#1C1917] hover:bg-[#F3EFE8]"
            }`}
          >
            Simulasi Individual NIM
          </button>
        </div>

        {tab === "utama" && isAdmin && (
          <button
            type="button"
            onClick={() => void handleTrainModels()}
            disabled={training}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#1E4D3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#163A2C] disabled:opacity-60"
          >
            {training
              ? "Melatih 2 Model (70:30 & 80:20)..."
              : "Latih & Bandingkan 2 Model"}
          </button>
        )}
      </div>

      {/* Tab 1: Perbandingan 2 Model & Manual */}
      {tab === "utama" && (
        <div className="space-y-4">
          {notice && (
            <div
              role="status"
              className="rounded-[8px] border border-[#BBF7D0] bg-[#E7F3EC] px-4 py-3 text-sm text-[#14532D]"
            >
              {notice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#7F1D1D]"
            >
              {error}
            </div>
          )}

          {/* 1. Kartu Info Model Aktif (putih beraksen garis kiri) */}
          {activeModel ? (
            <section className="rounded-[10px] border border-[#E5E0D8] border-l-4 border-l-[#1E4D3B] bg-white px-5 py-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-[6px] bg-[#E7F3EC] px-2.5 py-0.5 text-xs font-semibold text-[#14532D]">
                      Model aktif
                    </span>
                    <span className="text-xs text-[#57534E]">
                      Dipakai di Mode Pengguna
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-semibold text-[#1C1917]">
                    {activeModel.nama_model} (Split {activeModel.split_ratio})
                  </h2>
                  <p className="mt-1 font-mono-num text-sm text-[#57534E]">
                    Akurasi {formatPercent(activeModel.akurasi)} · F1-Macro{" "}
                    {activeModel.f1_macro.toFixed(4)}
                  </p>
                </div>

                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#57534E]">
                    Fitur:{" "}
                    <strong className="font-mono-num font-semibold text-[#1C1917]">
                      {activeModel.feature_codes.join(", ")}
                    </strong>
                  </p>
                </div>
              </div>
            </section>
          ) : (
            !loading && (
              <section className="rounded-[10px] border border-[#E5E0D8] border-l-4 border-l-[#78716C] bg-white px-5 py-4">
                <p className="text-sm font-medium text-[#1C1917]">
                  Belum ada model ML yang aktif.
                </p>
                <p className="mt-1 text-xs text-[#57534E]">
                  {isAdmin
                    ? "Pastikan perhitungan SPK WP sudah dijalankan, lalu tekan Latih & Bandingkan 2 Model di atas."
                    : "Hubungi admin untuk menjalankan pelatihan model terlebih dahulu."}
                </p>
              </section>
            )
          )}

          {/* 2. Tabel Perbandingan 4 Kombinasi Terbaru */}
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={compareCaptionId}
            className="table-scroll overflow-x-auto rounded-[10px] border border-[#E5E0D8] bg-white"
          >
            <table className="ledger-table w-full min-w-[860px] border-collapse text-left text-sm">
              <caption id={compareCaptionId} className="sr-only">
                Tabel perbandingan performa model MLP Backpropagation dan
                Decision Tree pada split 70:30 dan 80:20
              </caption>

              <thead>
                <tr className="border-b border-[#E5E0D8] bg-[#F3EFE8] text-xs font-semibold text-[#57534E]">
                  <th
                    scope="col"
                    className="sticky-col sticky left-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-3"
                  >
                    Model
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3">
                    Split
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-right"
                  >
                    Akurasi
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-right"
                  >
                    Precision
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-right"
                  >
                    Recall
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-right"
                  >
                    F1-Macro
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-right"
                  >
                    vs Manual
                  </th>
                  <th scope="col" className="whitespace-nowrap px-4 py-3">
                    Status
                  </th>
                  <th
                    scope="col"
                    className="whitespace-nowrap px-4 py-3 text-right"
                  >
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#E5E0D8]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-sm text-[#57534E]"
                    >
                      Memuat hasil evaluasi model...
                    </td>
                  </tr>
                ) : latestFour.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-4 py-10 text-center text-sm text-[#57534E]"
                    >
                      Belum ada riwayat evaluasi model ML.
                    </td>
                  </tr>
                ) : (
                  latestFour.map((ev) => {
                    const isSelected =
                      selectedModel?.id_evaluasi === ev.id_evaluasi;
                    return (
                      <tr
                        key={ev.id_evaluasi}
                        className="bg-white transition-colors hover:bg-[#FAF9F6]"
                      >
                        <th
                          scope="row"
                          className="sticky-col sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-3 font-medium text-[#1C1917]"
                        >
                          {ev.nama_model}
                        </th>
                        <td className="whitespace-nowrap px-4 py-3 font-mono-num text-[#1C1917]">
                          {ev.split_ratio}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                          {formatPercent(ev.akurasi)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                          {ev.precision_macro.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                          {ev.recall_macro.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num font-semibold text-[#1E4D3B]">
                          {ev.f1_macro.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                          {ev.akurasi_vs_manual !== null
                            ? `${(ev.akurasi_vs_manual * 100).toFixed(1)}% (${ev.manual_count})`
                            : "-"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {ev.is_active_model ? (
                            <span className="inline-flex items-center rounded-[6px] bg-[#E7F3EC] px-2.5 py-1 text-xs font-medium text-[#14532D]">
                              Aktif
                            </span>
                          ) : (
                            <span className="text-xs text-[#57534E]">
                              Cadangan
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              onClick={() => setSelectedId(ev.id_evaluasi)}
                              className={`inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[8px] border px-3 text-xs font-medium transition-colors ${
                                isSelected
                                  ? "border-[#1E4D3B] bg-[#E7F3EC] text-[#14532D]"
                                  : "border-[#78716C] bg-white text-[#1C1917] hover:bg-[#F3EFE8]"
                              }`}
                            >
                              {isSelected ? "Ditampilkan" : "Detail"}
                            </button>

                            {isAdmin && !ev.is_active_model && (
                              <button
                                type="button"
                                disabled={switchingId === ev.id_evaluasi}
                                onClick={() => void handleSetActive(ev)}
                                className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[8px] border border-[#1E4D3B] bg-white px-3 text-xs font-medium text-[#1E4D3B] transition-colors hover:bg-[#E7F3EC] disabled:opacity-60"
                              >
                                {switchingId === ev.id_evaluasi
                                  ? "Mengaktifkan..."
                                  : "Jadikan Aktif"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* 3. Grid Detail 2 Kolom untuk Model Terpilih */}
          {selectedModel && (
            <div className="grid gap-4 lg:grid-cols-2">
              <ConfusionMatrixCard
                title={`Confusion Matrix: ${selectedModel.nama_model} (${selectedModel.split_ratio})`}
                classes={selectedModel.classes}
                matrix={selectedModel.confusion_matrix}
              />

              <section className="rounded-[10px] border border-[#E5E0D8] bg-white p-5">
                <h2 className="text-base font-semibold text-[#1C1917]">
                  Metrik per Kelas: {selectedModel.nama_model} (
                  {selectedModel.split_ratio})
                </h2>
                <p className="mt-1 text-xs text-[#57534E]">
                  Precision, Recall, F1-Score, dan jumlah data uji (Support) per
                  kategori keputusan.
                </p>

                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby={metricCaptionId}
                  className="table-scroll mt-3 overflow-x-auto rounded-[8px] border border-[#E5E0D8]"
                >
                  <table className="ledger-table w-full border-collapse text-left text-sm">
                    <caption id={metricCaptionId} className="sr-only">
                      Metrik precision, recall, F1-score, dan support per kelas
                    </caption>
                    <thead>
                      <tr className="border-b border-[#E5E0D8] bg-[#F3EFE8] text-xs font-semibold text-[#57534E]">
                        <th scope="col" className="whitespace-nowrap px-3 py-2.5">
                          Kelas
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2.5 text-right"
                        >
                          Precision
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2.5 text-right"
                        >
                          Recall
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2.5 text-right"
                        >
                          F1-Score
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2.5 text-right"
                        >
                          Support
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E0D8]">
                      {(selectedModel.classes.length > 0
                        ? selectedModel.classes
                        : [...DEFAULT_CLASSES]
                      ).map((cls) => {
                        const metric = selectedModel.per_class_metrics[cls];
                        return (
                          <tr key={cls} className="bg-white">
                            <th
                              scope="row"
                              className="whitespace-nowrap px-3 py-2.5 font-normal"
                            >
                              {renderLabelBadge(cls)}
                            </th>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono-num text-[#1C1917]">
                              {metric ? metric.precision.toFixed(4) : "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono-num text-[#1C1917]">
                              {metric ? metric.recall.toFixed(4) : "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono-num font-semibold text-[#1E4D3B]">
                              {metric ? metric.f1.toFixed(4) : "-"}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono-num text-[#1C1917]">
                              {metric ? metric.support : 0}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* 4. Tabel Perbandingan vs Keputusan Manual Narasumber */}
          {manualTotal > 0 && data && (
            <section className="rounded-[10px] border border-[#E5E0D8] bg-white p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[#1C1917]">
                    Perbandingan vs Keputusan Manual Narasumber ({manualTotal}{" "}
                    Data)
                  </h2>
                  <p className="mt-1 text-xs text-[#57534E]">
                    Menguji kecocokan prediksi model aktif terhadap penilaian
                    langsung pemilik UM-01 &amp; UM-02.
                  </p>
                </div>

                <span className="inline-flex items-center rounded-[6px] bg-[#E7F3EC] px-3 py-1.5 font-mono-num text-xs font-semibold text-[#14532D]">
                  Cocok: {manualMatch}/{manualTotal} ({manualPercent}%)
                </span>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-labelledby={manualCaptionId}
                className="table-scroll overflow-x-auto rounded-[8px] border border-[#E5E0D8]"
              >
                <table className="ledger-table w-full min-w-[780px] border-collapse text-left text-sm">
                  <caption id={manualCaptionId} className="sr-only">
                    Perbandingan prediksi model aktif dengan keputusan manual
                    narasumber
                  </caption>

                  <thead>
                    <tr className="border-b border-[#E5E0D8] bg-[#F3EFE8] text-xs font-semibold text-[#57534E]">
                      <th
                        scope="col"
                        className="sticky-col sticky left-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-3"
                      >
                        Kode
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3">
                        UMKM
                      </th>
                      <th scope="col" className="whitespace-nowrap px-4 py-3">
                        Bahan baku
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-4 py-3 text-center"
                      >
                        Label SPK
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-4 py-3 text-center"
                      >
                        Manual narasumber
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-4 py-3 text-center"
                      >
                        Prediksi model
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-4 py-3 text-center"
                      >
                        Kesesuaian
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#E5E0D8]">
                    {data.manual_comparison.map((row) => (
                      <tr
                        key={row.kode_tawaran}
                        className="bg-white transition-colors hover:bg-[#FAF9F6]"
                      >
                        <th
                          scope="row"
                          className="sticky-col sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-3 font-mono-num font-semibold text-[#1C1917]"
                        >
                          {row.kode_tawaran}
                        </th>
                        <td className="whitespace-nowrap px-4 py-3 font-mono-num text-xs text-[#57534E]">
                          {row.umkm_asal || "-"}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#1C1917]">
                          {row.barang}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          {renderLabelBadge(row.label_spk)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          {renderLabelBadge(row.keputusan_manual)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          {renderLabelBadge(row.prediksi_model)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-center">
                          {row.cocok ? (
                            <span className="inline-flex items-center rounded-[6px] bg-[#E7F3EC] px-2.5 py-1 text-xs font-medium text-[#14532D]">
                              Cocok
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-[6px] bg-[#FEE2E2] px-2.5 py-1 text-xs font-medium text-[#7F1D1D]">
                              Beda
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Tab 2: Simulasi Individual Berbasis NIM */}
      {tab === "nim" && (
        <div className="space-y-4">
          <section className="rounded-[10px] border border-[#E5E0D8] bg-white p-5">
            <h2 className="text-base font-semibold text-[#1C1917]">
              Simulasi Individual Berbasis NIM
            </h2>
            <p className="mt-1 text-sm text-[#57534E]">
              Hitung rasio split (digit terakhir genap = 70:30, ganjil = 80:20)
              dan random_state (3 digit terakhir) tanpa menimpa model aktif
              produksi.
            </p>

            <form
              onSubmit={(event) => void handleRunSimulasiNim(event)}
              className="mt-4 flex flex-wrap items-end gap-3"
            >
              <div>
                <label
                  htmlFor="nim-input"
                  className="mb-1.5 block text-sm font-medium text-[#1C1917]"
                >
                  4 Digit Terakhir NIM
                </label>
                <input
                  id="nim-input"
                  type="text"
                  inputMode="numeric"
                  enterKeyHint="go"
                  pattern="\d{4}"
                  maxLength={4}
                  value={nimInput}
                  onChange={(event) =>
                    setNimInput(event.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  aria-describedby={nimHintId}
                  className="min-h-[44px] w-44 rounded-[8px] border border-[#78716C] bg-white px-3 font-mono-num text-base text-[#1C1917]"
                />
                <p id={nimHintId} className="mt-1 text-xs text-[#57534E]">
                  Masukkan tepat 4 angka (misal: 0123)
                </p>
              </div>

              <button
                type="submit"
                disabled={nimInput.length !== 4 || runningNim}
                className="mb-5 inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#1E4D3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#163A2C] disabled:opacity-60"
              >
                {runningNim ? "Menjalankan Simulasi..." : "Jalankan Simulasi NIM"}
              </button>
            </form>

            {nimError && (
              <div
                role="alert"
                className="mt-3 rounded-[8px] border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#7F1D1D]"
              >
                {nimError}
              </div>
            )}
          </section>

          {nimResult && (
            <>
              <div className="rounded-[10px] border border-[#E5E0D8] bg-white px-4 py-3 text-sm text-[#57534E]">
                <span className="font-mono-num font-semibold text-[#1C1917]">
                  NIM: ...{nimResult.nim_last4}
                </span>{" "}
                ·{" "}
                <span className="font-mono-num">
                  random_state = {nimResult.random_state}
                </span>{" "}
                ·{" "}
                <span className="font-mono-num">
                  Split = {nimResult.split_ratio} (Latih: {nimResult.train_size}
                  , Uji: {nimResult.test_size})
                </span>{" "}
                ·{" "}
                <span className="font-mono-num">
                  Fitur: {nimResult.feature_codes.join(", ")}
                </span>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {nimResult.models.map((model) => (
                  <div key={model.nama_model} className="space-y-3">
                    <section className="rounded-[10px] border border-[#E5E0D8] bg-white p-5">
                      <h3 className="text-base font-semibold text-[#1C1917]">
                        {model.nama_model}
                      </h3>

                      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] p-3">
                          <p className="text-xs text-[#57534E]">Akurasi</p>
                          <p className="mt-1 font-mono-num text-sm font-semibold text-[#1C1917]">
                            {formatPercent(model.akurasi)}
                          </p>
                        </div>

                        <div className="rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] p-3">
                          <p className="text-xs text-[#57534E]">Precision</p>
                          <p className="mt-1 font-mono-num text-sm font-semibold text-[#1C1917]">
                            {model.precision_macro.toFixed(4)}
                          </p>
                        </div>

                        <div className="rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] p-3">
                          <p className="text-xs text-[#57534E]">Recall</p>
                          <p className="mt-1 font-mono-num text-sm font-semibold text-[#1C1917]">
                            {model.recall_macro.toFixed(4)}
                          </p>
                        </div>

                        <div className="rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] p-3">
                          <p className="text-xs text-[#57534E]">F1-Macro</p>
                          <p className="mt-1 font-mono-num text-sm font-semibold text-[#1E4D3B]">
                            {model.f1_macro.toFixed(4)}
                          </p>
                        </div>
                      </div>
                    </section>

                    <ConfusionMatrixCard
                      title={`Confusion Matrix: ${model.nama_model} (${nimResult.split_ratio})`}
                      classes={model.classes}
                      matrix={model.confusion_matrix}
                    />
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
