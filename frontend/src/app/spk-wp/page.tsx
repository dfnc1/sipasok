"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";

import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";
import {
  apiFetch,
  apiDownload,
  ApiError,
  type LabelSPK,
  type WPHasilResponse,
  type WPItemOut,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type LabelFilter = "Semua" | LabelSPK;
type SortKey = "peringkat" | "kode_tawaran" | "barang" | "vektor_s" | "vektor_v";
type SortDirection = "ascending" | "descending";

interface WPHasilExtended extends WPHasilResponse {
  total_alternatif_terhitung?: number;
  total_alternatif_belum_lengkap?: number;
}

const FILTER_TABS: readonly LabelFilter[] = [
  "Semua",
  "Utama",
  "Cadangan",
  "Skip",
];

const SORT_LABELS: Record<SortKey, string> = {
  peringkat: "Rank",
  kode_tawaran: "Kode",
  barang: "Bahan baku",
  vektor_s: "Vektor S",
  vektor_v: "Vektor V",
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

function formatSignedWeight(value: number): string {
  const prefix = value >= 0 ? "+" : "";
  return `${prefix}${value.toFixed(4)}`;
}

export default function SpkWpPage() {
  const { user, loading: authLoading } = useAuth();
  const canRecalc = user?.role === "admin" || user?.role === "penilai";
  const canExport = user?.role === "admin" || user?.role === "pimpinan";
  const captionId = useId();

  const [data, setData] = useState<WPHasilExtended | null>(null);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [exporting, setExporting] = useState<"pdf" | "excel" | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [labelFilter, setLabelFilter] = useState<LabelFilter>("Semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("peringkat");
  const [sortDir, setSortDir] = useState<SortDirection>("ascending");
  const [sortAnnouncement, setSortAnnouncement] = useState("");

  const idCollator = useMemo(
    () => new Intl.Collator("id", { numeric: true, sensitivity: "base" }),
    []
  );

  const loadHasil = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<WPHasilExtended>("/api/wp/hasil", {
        method: "GET",
      });
      setData(res);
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
    if (!user) {
      setLoading(false);
      return;
    }
    void loadHasil();
  }, [authLoading, user, loadHasil]);

  async function handleRecalculate() {
    if (!canRecalc || calculating) {
      return;
    }
    setCalculating(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<WPHasilExtended>("/api/wp/hitung", {
        method: "POST",
      });
      setData(res);
      const totalTerhitung =
        res.total_alternatif_terhitung ?? res.items.length;
      setNotice(
        `Perhitungan Weighted Product selesai: ${totalTerhitung} alternatif terhitung (total V = ${res.sum_vektor_v.toFixed(6)}).`
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCalculating(false);
    }
  }

  async function handleExport(format: "pdf" | "excel") {
    if (!canExport || exporting !== null) {
      return;
    }

    setExporting(format);
    setError("");
    setNotice("");

    try {
      if (format === "excel") {
        await apiDownload(
          "/api/laporan/export/excel",
          "Laporan_SPK_SiPasok.xlsx"
        );
        setNotice("Laporan Excel berhasil diunduh.");
      } else {
        await apiDownload(
          "/api/laporan/export/pdf",
          "Laporan_SPK_SiPasok.pdf"
        );
        setNotice("Laporan PDF berhasil diunduh.");
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setExporting(null);
    }
  }

  function handleSort(column: SortKey) {
    const nextDir: SortDirection =
      sortKey === column && sortDir === "ascending"
        ? "descending"
        : "ascending";
    setSortKey(column);
    setSortDir(nextDir);
    setSortAnnouncement(
      `Tabel diurutkan berdasarkan ${SORT_LABELS[column]} secara ${nextDir === "ascending" ? "menaik" : "menurun"}.`
    );
  }

  function handleResetFilter() {
    setLabelFilter("Semua");
    setSearchQuery("");
  }

  const kriteriaAktif = useMemo(
    () => data?.kriteria_aktif ?? [],
    [data]
  );

  const allItems = useMemo(() => data?.items ?? [], [data]);

  const hasActiveFilter =
    labelFilter !== "Semua" || searchQuery.trim().length > 0;

  const filteredItems = useMemo<WPItemOut[]>(() => {
    const keyword = searchQuery.trim().toLowerCase();
    const filtered = allItems.filter((item) => {
      if (labelFilter !== "Semua" && item.label_spk !== labelFilter) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      const haystack = [
        item.kode_tawaran,
        item.barang,
        item.umkm_asal ?? "",
        item.kode_supplier ?? "",
        item.label_spk,
        item.keputusan_manual ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(keyword);
    });

    const directionFactor = sortDir === "ascending" ? 1 : -1;

    return [...filtered].sort((a, b) => {
      let comparison = 0;
      if (sortKey === "peringkat") {
        comparison = a.peringkat - b.peringkat;
      } else if (sortKey === "kode_tawaran") {
        comparison = idCollator.compare(a.kode_tawaran, b.kode_tawaran);
      } else if (sortKey === "barang") {
        comparison = idCollator.compare(a.barang, b.barang);
      } else if (sortKey === "vektor_s") {
        comparison = a.vektor_s - b.vektor_s;
      } else if (sortKey === "vektor_v") {
        comparison = a.vektor_v - b.vektor_v;
      }

      if (comparison !== 0) {
        return comparison * directionFactor;
      }
      return a.peringkat - b.peringkat;
    });
  }, [allItems, labelFilter, searchQuery, sortKey, sortDir, idCollator]);

  const totalTerhitung = data?.total_alternatif_terhitung ?? allItems.length;
  const totalBelumLengkap = data?.total_alternatif_belum_lengkap ?? 0;
  const sumVektorV = data?.sum_vektor_v ?? 0;
  const countUtama = data?.ringkasan_label?.Utama ?? 0;
  const countCadangan = data?.ringkasan_label?.Cadangan ?? 0;
  const countSkip = data?.ringkasan_label?.Skip ?? 0;
  const totalColumns = 9 + kriteriaAktif.length;

  function renderSortIcon(column: SortKey) {
    if (sortKey !== column) {
      return (
        <span aria-hidden="true" className="text-[#78716C]">
          ⇅
        </span>
      );
    }
    return (
      <span aria-hidden="true" className="text-[#1E4D3B]">
        {sortDir === "ascending" ? "▲" : "▼"}
      </span>
    );
  }

  return (
    <AppShell
      title="Hasil SPK Weighted Product"
      subtitle="Urutan peringkat supplier berdasarkan bobot kriteria aktif, Vektor S, dan Vektor V."
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      {/* 1. Strip Ringkasan Operasional Tunggal + Disclosure Bobot Ternormalisasi */}
      <section className="mb-4 rounded-[10px] border border-[#E5E0D8] bg-white px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[#57534E]">
            <span>
              Terhitung:{" "}
              <strong className="font-mono-num font-semibold text-[#1C1917]">
                {totalTerhitung}
              </strong>
              {totalBelumLengkap > 0 && (
                <span className="ml-1 text-xs text-[#78350F]">
                  ({totalBelumLengkap} belum lengkap)
                </span>
              )}
            </span>

            <span className="inline-flex items-center gap-1.5">
              <StatusBadge status="Utama" />
              <strong className="font-mono-num font-semibold text-[#1C1917]">
                {countUtama}
              </strong>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <StatusBadge status="Cadangan" />
              <strong className="font-mono-num font-semibold text-[#1C1917]">
                {countCadangan}
              </strong>
            </span>

            <span className="inline-flex items-center gap-1.5">
              <StatusBadge status="Skip" />
              <strong className="font-mono-num font-semibold text-[#1C1917]">
                {countSkip}
              </strong>
            </span>

            <span>
              Total V:{" "}
              <strong className="font-mono-num font-semibold text-[#1C1917]">
                {sumVektorV.toFixed(6)}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canRecalc && (
              <button
                type="button"
                onClick={() => void handleRecalculate()}
                disabled={calculating}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#1E4D3B] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#163A2C] disabled:opacity-60"
              >
                {calculating ? "Menghitung..." : "Hitung Ulang WP"}
              </button>
            )}
            {canExport && (
              <>
                <button
                  type="button"
                  onClick={() => void handleExport("excel")}
                  disabled={exporting !== null}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#78716C] bg-white px-3.5 text-sm font-medium text-[#1C1917] hover:bg-[#FAF9F6] active:bg-[#EFECE5] disabled:opacity-60"
                >
                  {exporting === "excel" ? "Mengunduh..." : "Unduh Excel"}
                </button>

                <button
                  type="button"
                  onClick={() => void handleExport("pdf")}
                  disabled={exporting !== null}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#78716C] bg-white px-3.5 text-sm font-medium text-[#1C1917] hover:bg-[#FAF9F6] active:bg-[#EFECE5] disabled:opacity-60"
                >
                  {exporting === "pdf" ? "Mengunduh..." : "Unduh PDF"}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-3 border-t border-[#E5E0D8] pt-2.5 text-xs text-[#57534E]">
          <details>
            <summary className="cursor-pointer py-1.5 font-medium text-[#1C1917]">
              Lihat bobot ternormalisasi ({kriteriaAktif.length} kriteria aktif)
            </summary>
            {kriteriaAktif.length === 0 ? (
              <p className="mt-2 text-xs text-[#57534E]">
                Belum ada kriteria aktif yang terbaca.
              </p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
                {kriteriaAktif.map((k) => (
                  <span key={k.kode_kriteria}>
                    {k.kode_kriteria} ({k.jenis}, b={k.bobot}):{" "}
                    <strong className="font-mono-num font-semibold text-[#1E4D3B]">
                      {formatSignedWeight(k.bobot_norm)}
                    </strong>
                  </span>
                ))}
              </div>
            )}
          </details>
        </div>
      </section>

      {/* 2. Banner Feedback */}
      {notice && (
        <div
          role="status"
          className="mb-4 rounded-[8px] border border-[#BBF7D0] bg-[#E7F3EC] px-4 py-3 text-sm text-[#14532D]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-[8px] border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-sm text-[#7F1D1D]"
        >
          {error}
        </div>
      )}

      {/* 3. Baris Filter & Pencarian */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter kategori keputusan"
          className="flex flex-wrap items-center gap-2"
        >
          {FILTER_TABS.map((tab) => {
            const active = labelFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => setLabelFilter(tab)}
                className={`min-h-[44px] rounded-[8px] px-3.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#1E4D3B] text-white"
                    : "border border-[#78716C] bg-white text-[#1C1917] hover:bg-[#F3EFE8]"
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:justify-end">
          <p className="text-sm text-[#57534E]">
            Menampilkan{" "}
            <strong className="font-mono-num font-semibold text-[#1C1917]">
              {filteredItems.length}
            </strong>{" "}
            dari{" "}
            <strong className="font-mono-num font-semibold text-[#1C1917]">
              {allItems.length}
            </strong>
          </p>

          <search className="w-full sm:w-72">
            <input
              type="search"
              aria-label="Cari kode atau bahan baku"
              placeholder="Cari kode atau bahan baku..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 text-sm text-[#1C1917] placeholder:text-[#57534E]"
            />
          </search>
        </div>
      </div>

      {/* 4. Live Region Sort */}
      <div role="status" aria-live="polite" className="visually-hidden sr-only">
        {sortAnnouncement}
      </div>

      {/* 5. Tabel Peringkat SPK WP */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-scroll max-h-[68dvh] overflow-auto rounded-[10px] border border-[#E5E0D8] bg-white"
      >
        <table className="ledger-table w-full min-w-[940px] border-collapse text-left text-sm">
          <caption id={captionId} className="sr-only">
            Tabel peringkat supplier berdasarkan hasil metode Weighted Product
          </caption>

          <thead>
            <tr className="border-b border-[#E5E0D8] bg-[#F3EFE8] text-xs font-semibold text-[#57534E]">
              <th
                scope="col"
                aria-sort={sortKey === "peringkat" ? sortDir : "none"}
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-2 text-right"
              >
                <button
                  type="button"
                  onClick={() => handleSort("peringkat")}
                  className="sort-trigger-right inline-flex min-h-[44px] items-center justify-end gap-1.5 font-semibold text-[#57534E] hover:text-[#1C1917]"
                >
                  <span>Rank</span>
                  {renderSortIcon("peringkat")}
                </button>
              </th>

              <th
                scope="col"
                aria-sort={sortKey === "kode_tawaran" ? sortDir : "none"}
                className="sticky-col sticky left-0 top-0 z-20 whitespace-nowrap bg-[#F3EFE8] px-4 py-2"
              >
                <button
                  type="button"
                  onClick={() => handleSort("kode_tawaran")}
                  className="sort-trigger inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[#57534E] hover:text-[#1C1917]"
                >
                  <span>Kode</span>
                  {renderSortIcon("kode_tawaran")}
                </button>
              </th>

              <th
                scope="col"
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-3"
              >
                UMKM
              </th>

              <th
                scope="col"
                aria-sort={sortKey === "barang" ? sortDir : "none"}
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-2"
              >
                <button
                  type="button"
                  onClick={() => handleSort("barang")}
                  className="sort-trigger inline-flex min-h-[44px] items-center gap-1.5 font-semibold text-[#57534E] hover:text-[#1C1917]"
                >
                  <span>Bahan baku</span>
                  {renderSortIcon("barang")}
                </button>
              </th>

              <th
                scope="col"
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-3"
              >
                Pemasok
              </th>

              {kriteriaAktif.map((k) => (
                <th
                  key={k.kode_kriteria}
                  scope="col"
                  title={k.nama_kriteria}
                  className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-3 py-3 text-right font-mono-num"
                >
                  {k.kode_kriteria}
                </th>
              ))}

              <th
                scope="col"
                aria-sort={sortKey === "vektor_s" ? sortDir : "none"}
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-2 text-right"
              >
                <button
                  type="button"
                  onClick={() => handleSort("vektor_s")}
                  className="sort-trigger-right inline-flex min-h-[44px] items-center justify-end gap-1.5 font-semibold text-[#57534E] hover:text-[#1C1917]"
                >
                  <span>Vektor S</span>
                  {renderSortIcon("vektor_s")}
                </button>
              </th>

              <th
                scope="col"
                aria-sort={sortKey === "vektor_v" ? sortDir : "none"}
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-2 text-right"
              >
                <button
                  type="button"
                  onClick={() => handleSort("vektor_v")}
                  className="sort-trigger-right inline-flex min-h-[44px] items-center justify-end gap-1.5 font-semibold text-[#57534E] hover:text-[#1C1917]"
                >
                  <span>Vektor V</span>
                  {renderSortIcon("vektor_v")}
                </button>
              </th>

              <th
                scope="col"
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-3 text-center"
              >
                Label SPK
              </th>

              <th
                scope="col"
                className="sticky top-0 z-10 whitespace-nowrap bg-[#F3EFE8] px-4 py-3 text-center"
              >
                Manual
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#E5E0D8]">
            {loading ? (
              <tr>
                <td
                  colSpan={totalColumns}
                  className="px-4 py-10 text-center text-sm text-[#57534E]"
                >
                  Memuat hasil perhitungan SPK Weighted Product...
                </td>
              </tr>
            ) : filteredItems.length === 0 ? (
              <tr>
                <td
                  colSpan={totalColumns}
                  className="px-4 py-10 text-center text-sm text-[#57534E]"
                >
                  {allItems.length > 0 && hasActiveFilter ? (
                    <div className="flex flex-col items-center gap-3">
                      <p>
                        Tidak ada alternatif yang cocok dengan filter atau kata
                        kunci pencarian.
                      </p>
                      <button
                        type="button"
                        onClick={handleResetFilter}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] border border-[#78716C] bg-white px-4 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE8]"
                      >
                        Reset filter
                      </button>
                    </div>
                  ) : (
                    "Belum ada hasil perhitungan WP. Tekan Hitung Ulang WP di atas untuk memulai."
                  )}
                </td>
              </tr>
            ) : (
              filteredItems.map((item) => (
                <tr
                  key={item.id_alternatif}
                  className="bg-white transition-colors hover:bg-[#FAF9F6]"
                >
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num font-bold text-[#1C1917]">
                    #{item.peringkat}
                  </td>

                  <th
                    scope="row"
                    className="sticky-col sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-3 font-mono-num font-semibold text-[#1C1917]"
                  >
                    {item.kode_tawaran}
                  </th>

                  <td className="whitespace-nowrap px-4 py-3 font-mono-num text-xs text-[#57534E]">
                    {item.umkm_asal || "-"}
                  </td>

                  <td className="px-4 py-3 font-medium text-[#1C1917]">
                    {item.barang}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3 font-mono-num text-xs text-[#57534E]">
                    {item.kode_supplier || "-"}
                  </td>

                  {kriteriaAktif.map((k) => (
                    <td
                      key={k.kode_kriteria}
                      className="whitespace-nowrap px-3 py-3 text-right font-mono-num text-[#1C1917]"
                    >
                      {item.nilai_kriteria[k.kode_kriteria] ?? "-"}
                    </td>
                  ))}

                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                    {item.vektor_s.toFixed(4)}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num font-semibold text-[#1E4D3B]">
                    {item.vektor_v.toFixed(6)}
                  </td>

                  <td className="whitespace-nowrap px-4 py-3 text-center">
                    <StatusBadge status={item.label_spk} />
                  </td>

                  <td className="whitespace-nowrap px-4 py-3 text-center">
                    {item.keputusan_manual ? (
                      <StatusBadge status={item.keputusan_manual} />
                    ) : (
                      <span className="text-xs text-[#57534E]">-</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AppShell>
  );
}
