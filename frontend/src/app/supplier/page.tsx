
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "@/components/AppShell";
import ModalDialog from "@/components/ModalDialog";
import ConfirmDialog from "@/components/ConfirmDialog";
import StatusBadge from "@/components/StatusBadge";
import { apiFetch, type KriteriaOut } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

type Supplier = {
  id_alternatif: number;
  kode_tawaran: string;
  umkm_asal: string | null;
  barang: string;
  kode_supplier: string | null;
  catatan: string | null;
  keputusan_manual: "Utama" | "Cadangan" | "Skip" | null;
  created_at?: string;
  nilai_kriteria: Record<string, number>;
  peringkat?: number | null;
  label_spk?: "Utama" | "Cadangan" | "Skip" | null;
};

type FormDataSupplier = {
  kode_tawaran: string;
  umkm_asal: string;
  barang: string;
  kode_supplier: string;
  catatan: string;
  nilai_kriteria: Record<string, number>;
};

type SortKey =
  | "kode_tawaran"
  | "umkm_asal"
  | "barang"
  | "kode_supplier";

const EMPTY_FORM: FormDataSupplier = {
  kode_tawaran: "",
  umkm_asal: "",
  barang: "",
  kode_supplier: "",
  catatan: "",
  nilai_kriteria: {},
};

const collator = new Intl.Collator("id", {
  numeric: true,
  sensitivity: "base",
});

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan yang tidak diketahui.";
}

export default function SupplierPage() {
  const { user } = useAuth();
  const canManageSuppliers =
    user?.role === "admin" || user?.role === "penilai";
  const isAdmin = user?.role === "admin";
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [criteria, setCriteria] = useState<KriteriaOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [umkmFilter, setUmkmFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("kode_tawaran");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState<FormDataSupplier>(EMPTY_FORM);

  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCriterion, setBulkCriterion] = useState("");
  const [bulkScale, setBulkScale] = useState("3");
  const [bulkLoading, setBulkLoading] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [supplierData, criteriaData] = await Promise.all([
        apiFetch<Supplier[]>("/api/alternatif"),
        apiFetch<KriteriaOut[]>("/api/kriteria?active_only=true"),
      ]);

      setSuppliers(supplierData);
      setCriteria(criteriaData);

      if (criteriaData.length > 0) {
        setBulkCriterion((current) =>
          current || String(criteriaData[0].id_kriteria)
        );
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const umkmOptions = useMemo(() => {
    return Array.from(
      new Set(
        suppliers
          .map((item) => item.umkm_asal)
          .filter((value): value is string => Boolean(value))
      )
    ).sort(collator.compare);
  }, [suppliers]);

  const filteredSuppliers = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    const result = suppliers.filter((item) => {
      const matchesSearch =
        !keyword ||
        [
          item.kode_tawaran,
          item.umkm_asal,
          item.barang,
          item.kode_supplier,
          item.catatan,
        ].some((value) => value?.toLowerCase().includes(keyword));

      const matchesUmkm =
        umkmFilter === "all" || item.umkm_asal === umkmFilter;

      return matchesSearch && matchesUmkm;
    });

    return [...result].sort((a, b) => {
      const first = a[sortKey] ?? "";
      const second = b[sortKey] ?? "";
      const comparison = collator.compare(String(first), String(second));

      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [suppliers, search, umkmFilter, sortKey, sortDirection]);

  const ratedCount = suppliers.filter((item) =>
    criteria.length > 0 &&
    criteria.every(
      (criterion) =>
        typeof item.nilai_kriteria?.[criterion.kode_kriteria] === "number"
    )
  ).length;

  const unratedCount = suppliers.length - ratedCount;

  function changeSort(key: SortKey) {
    if (sortKey === key) {
      setSortDirection((current) =>
        current === "asc" ? "desc" : "asc"
      );
    } else {
      setSortKey(key);
      setSortDirection("asc");
    }
  }

  function sortLabel(key: SortKey) {
    if (sortKey !== key) return "Tidak diurutkan";
    return sortDirection === "asc" ? "Urut naik" : "Urut turun";
  }

  function openAddForm() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError("");
    setFormOpen(true);
  }

  function openEditForm(supplier: Supplier) {
    setEditing(supplier);
    setForm({
      kode_tawaran: supplier.kode_tawaran,
      umkm_asal: supplier.umkm_asal ?? "",
      barang: supplier.barang,
      kode_supplier: supplier.kode_supplier ?? "",
      catatan: supplier.catatan ?? "",
      nilai_kriteria: { ...(supplier.nilai_kriteria ?? {}) },
    });
    setError("");
    setFormOpen(true);
  }

  function updateField(
    field: keyof Omit<FormDataSupplier, "nilai_kriteria">,
    value: string
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateScore(code: string, value: string) {
    setForm((current) => {
      const scores = { ...current.nilai_kriteria };

      if (value === "") {
        delete scores[code];
      } else {
        scores[code] = Number(value);
      }

      return { ...current, nilai_kriteria: scores };
    });
  }

  async function submitSupplier(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        kode_tawaran: form.kode_tawaran.trim().toUpperCase(),
        umkm_asal: form.umkm_asal.trim() || null,
        barang: form.barang.trim(),
        kode_supplier: form.kode_supplier.trim() || null,
        catatan: form.catatan.trim() || null,
        nilai_kriteria: form.nilai_kriteria,
      };

      if (editing) {
        await apiFetch(`/api/alternatif/${editing.id_alternatif}`, {
          method: "PUT",
          body: JSON.stringify({
            umkm_asal: payload.umkm_asal,
            barang: payload.barang,
            kode_supplier: payload.kode_supplier,
            catatan: payload.catatan,
            nilai_kriteria: payload.nilai_kriteria,
            clear_keputusan_manual: true,
          }),
        });

        setSuccess("Data supplier berhasil diperbarui.");
      } else {
        await apiFetch("/api/alternatif", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        setSuccess("Supplier berhasil ditambahkan.");
      }

      setFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function deleteSupplier() {
    if (!deleteTarget) return;

    setDeleting(true);
    setError("");

    try {
      await apiFetch(`/api/alternatif/${deleteTarget.id_alternatif}`, {
        method: "DELETE",
      });

      setDeleteTarget(null);
      setSuccess("Supplier berhasil dihapus.");
      await loadData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  async function importExcel(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!importFile) {
      setError("Pilih file Excel terlebih dahulu.");
      return;
    }

    if (!importFile.name.toLowerCase().endsWith(".xlsx")) {
      setError("Format file harus .xlsx.");
      return;
    }

    if (importFile.size > 5 * 1024 * 1024) {
      setError("Ukuran file maksimal 5 MB.");
      return;
    }

    setImporting(true);
    setError("");
    setSuccess("");

    try {
      const body = new FormData();
      body.append("file", importFile);

      const result = await apiFetch<{
        kriteria_diimpor: number;
        alternatif_baru: number;
        alternatif_diperbarui: number;
        baris_dilewati: number;
      }>("/api/alternatif/import-excel", {
        method: "POST",
        body,
      });

      setSuccess(
        `Import selesai. ${result.alternatif_baru} supplier baru, ` +
        `${result.alternatif_diperbarui} diperbarui, ` +
        `${result.kriteria_diimpor} kriteria diimpor, ` +
        `${result.baris_dilewati} baris dilewati.`
      );

      setImportOpen(false);
      setImportFile(null);
      await loadData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setImporting(false);
    }
  }

  async function submitBulkDefault(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!bulkCriterion) {
      setError("Pilih kriteria terlebih dahulu.");
      return;
    }

    setBulkLoading(true);
    setError("");
    setSuccess("");

    try {
      const result = await apiFetch<{
        kode_kriteria: string;
        nilai_skala: number;
        diisi: number;
        dilewati: number;
      }>("/api/penilaian/bulk-default", {
        method: "POST",
        body: JSON.stringify({
          id_kriteria: Number(bulkCriterion),
          nilai_skala: Number(bulkScale),
          only_missing: true,
        }),
      });

      setSuccess(
        `Pengisian ${result.kode_kriteria} selesai. ` +
        `${result.diisi} nilai diisi dan ${result.dilewati} dilewati.`
      );

      setBulkOpen(false);
      await loadData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBulkLoading(false);
    }
  }

  return (
    <AppShell
      title="Data Supplier"
      subtitle="Kelola supplier, penilaian, dan impor data UMKM."
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      <div className="space-y-6">
        {(error || success) && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-lg border px-4 py-3 text-sm ${
              error
                ? "border-red-300 bg-red-50 text-red-800"
                : "border-green-300 bg-green-50 text-green-900"
            }`}
          >
            {error || success}
            <button
              type="button"
              onClick={() => {
                setError("");
                setSuccess("");
              }}
              className="ml-3 font-semibold underline"
            >
              Tutup
            </button>
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-600">Total Supplier</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-stone-900">
              {suppliers.length}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-600">Penilaian Lengkap</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-green-800">
              {ratedCount}
            </p>
          </div>

          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <p className="text-sm text-stone-600">Belum Lengkap</p>
            <p className="mt-2 text-3xl font-semibold tabular-nums text-amber-700">
              {unratedCount}
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-5">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div>
              <h2 className="text-lg font-semibold text-stone-900">
                Daftar Supplier
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Data supplier dan nilai berdasarkan kriteria aktif.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {canManageSuppliers && (
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="min-h-11 rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-800"
              >
                Import Excel
              </button>
              )}

              {isAdmin && (
              <button
                type="button"
                onClick={() => setBulkOpen(true)}
                className="min-h-11 rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-800"
              >
                Isi Nilai Massal
              </button>
              )}

              {canManageSuppliers && (
              <button
                type="button"
                onClick={openAddForm}
                className="min-h-11 rounded-lg bg-green-900 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800"
              >
                + Tambah Supplier
              </button>
              )}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">
                Cari supplier
              </span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari kode, barang, UMKM..."
                className="min-h-11 w-full rounded-lg border border-stone-300 px-3 text-sm text-stone-900 outline-none focus:border-green-800 focus:ring-2 focus:ring-green-800/20"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">
                Filter UMKM
              </span>
              <select
                value={umkmFilter}
                onChange={(event) => setUmkmFilter(event.target.value)}
                className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm text-stone-900 outline-none focus:border-green-800 focus:ring-2 focus:ring-green-800/20"
              >
                <option value="all">Semua UMKM</option>
                {umkmOptions.map((umkm) => (
                  <option key={umkm} value={umkm}>
                    {umkm}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-stone-600">
            <span>
              Menampilkan {filteredSuppliers.length} dari {suppliers.length} supplier
            </span>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setUmkmFilter("all");
              }}
              className="font-medium text-green-900 underline underline-offset-2"
            >
              Reset filter
            </button>
          </div>

          <div className="mt-4 overflow-x-auto rounded-lg border border-stone-200">
            <table className="w-full min-w-[850px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 bg-stone-100 text-stone-800">
                <tr>
                  <th scope="col" className="px-4 py-3">No.</th>

                  {(
                    [
                      ["kode_tawaran", "Kode Tawaran"],
                      ["umkm_asal", "UMKM Asal"],
                      ["barang", "Barang"],
                      ["kode_supplier", "Kode Supplier"],
                    ] as [SortKey, string][]
                  ).map(([key, label]) => (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={
                        sortKey === key
                          ? sortDirection === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      className={`px-4 py-3 font-semibold ${
                        key === "kode_tawaran"
                          ? "sticky left-0 z-20 bg-stone-100"
                          : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => changeSort(key)}
                        className="rounded text-left hover:text-green-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-800"
                      >
                        {label}
                        <span aria-hidden="true" className="ml-1">
                          {sortKey === key
                            ? sortDirection === "asc"
                              ? "↑"
                              : "↓"
                            : "↕"}
                        </span>
                      </button>
                    </th>
                  ))}

                  <th scope="col" className="px-4 py-3">Penilaian</th>
                  <th scope="col" className="px-4 py-3">Keputusan</th>
                  <th scope="col" className="px-4 py-3">Catatan</th>
                  {canManageSuppliers && (
                    <th scope="col" className="px-4 py-3">Aksi</th>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-stone-200">
                {loading ? (
                  <tr>
                    <td colSpan={canManageSuppliers ? 10 : 9} className="px-4 py-12 text-center text-stone-600">
                      Memuat data supplier...
                    </td>
                  </tr>
                ) : filteredSuppliers.length === 0 ? (
                  <tr>
                    <td colSpan={canManageSuppliers ? 10 : 9} className="px-4 py-12 text-center">
                      <p className="font-semibold text-stone-800">
                        Data supplier tidak ditemukan.
                      </p>
                      <p className="mt-1 text-sm text-stone-600">
                        Coba ubah kata pencarian atau reset filter.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSearch("");
                          setUmkmFilter("all");
                        }}
                        className="mt-3 font-medium text-green-900 underline"
                      >
                        Reset pencarian
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredSuppliers.map((supplier, index) => {
                    const complete =
                      criteria.length > 0 &&
                      criteria.every(
                        (criterion) =>
                          typeof supplier.nilai_kriteria?.[
                            criterion.kode_kriteria
                          ] === "number"
                      );

                    return (
                      <tr
                        key={supplier.id_alternatif}
                        className="hover:bg-stone-50"
                      >
                        <td className="px-4 py-3 tabular-nums text-stone-600">
                          {index + 1}
                        </td>

                        <td className="sticky left-0 z-[1] bg-white px-4 py-3 font-mono font-semibold tabular-nums text-stone-900">
                          {supplier.kode_tawaran}
                        </td>

                        <td className="px-4 py-3">
                          {supplier.umkm_asal || "-"}
                        </td>

                        <td className="px-4 py-3 font-medium text-stone-900">
                          {supplier.barang}
                        </td>

                        <td className="px-4 py-3 font-mono tabular-nums">
                          {supplier.kode_supplier || "-"}
                        </td>

                        <td className="px-4 py-3">
                          {complete ? (
                            <span className="font-medium text-green-800">
                              Lengkap
                            </span>
                          ) : (
                            <span className="font-medium text-amber-700">
                              Belum lengkap
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          {supplier.label_spk ? (
                            <StatusBadge status={supplier.label_spk} />
                          ) : supplier.keputusan_manual ? (
                            <StatusBadge status={supplier.keputusan_manual} />
                          ) : (
                            <span className="text-stone-500">-</span>
                          )}
                        </td>

                        <td className="max-w-[220px] px-4 py-3 text-stone-600">
                          {supplier.catatan || "-"}
                        </td>

                        {canManageSuppliers && (
                          <td className="px-4 py-3">
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => openEditForm(supplier)}
                                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#78716C] bg-white px-3 py-2 text-sm font-medium text-[#1C1917] hover:bg-[#F3EFE8]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(supplier)}
                                className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#991B1B] bg-white px-3 py-2 text-sm font-medium text-[#991B1B] hover:bg-[#FEF2F2]"
                              >
                                Hapus
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <p className="sr-only" aria-live="polite">
            Data diurutkan berdasarkan {sortKey}, {sortLabel(sortKey)}.
            Menampilkan {filteredSuppliers.length} supplier.
          </p>
        </section>
      </div>

      <ModalDialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? "Edit Supplier" : "Tambah Supplier"}
        description="Isi informasi supplier dan nilai untuk setiap kriteria aktif."
        size="lg"
      >
        <form onSubmit={submitSupplier} className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">
                Kode Tawaran *
              </span>
              <input
                required
                minLength={2}
                maxLength={20}
                disabled={Boolean(editing)}
                value={form.kode_tawaran}
                onChange={(event) =>
                  updateField("kode_tawaran", event.target.value)
                }
                placeholder="SUP-01"
                className="min-h-11 w-full rounded-lg border border-stone-300 px-3 text-sm disabled:bg-stone-100"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">
                UMKM Asal
              </span>
              <input
                maxLength={30}
                value={form.umkm_asal}
                onChange={(event) =>
                  updateField("umkm_asal", event.target.value)
                }
                placeholder="UM-01"
                className="min-h-11 w-full rounded-lg border border-stone-300 px-3 text-sm"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">
                Nama Barang *
              </span>
              <input
                required
                maxLength={100}
                value={form.barang}
                onChange={(event) =>
                  updateField("barang", event.target.value)
                }
                placeholder="Contoh: Ayam"
                className="min-h-11 w-full rounded-lg border border-stone-300 px-3 text-sm"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-stone-700">
                Kode Supplier
              </span>
              <input
                maxLength={20}
                value={form.kode_supplier}
                onChange={(event) =>
                  updateField("kode_supplier", event.target.value)
                }
                placeholder="P-01"
                className="min-h-11 w-full rounded-lg border border-stone-300 px-3 text-sm"
              />
            </label>
          </div>

          <div>
            <h3 className="font-semibold text-stone-900">
              Penilaian Kriteria Aktif
            </h3>
            <p className="mt-1 text-sm text-stone-600">
              Pilihan skala mengikuti pengaturan kriteria dari administrator.
            </p>

            {criteria.length === 0 ? (
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                Belum ada kriteria aktif. Tambahkan kriteria terlebih dahulu.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {criteria.map((criterion) => (
                  <label
                    key={criterion.id_kriteria}
                    className="block"
                  >
                    <span className="mb-1 block text-sm font-medium text-stone-800">
                      {criterion.kode_kriteria} · {criterion.nama_kriteria}
                    </span>
                    <select
                      value={
                        form.nilai_kriteria[criterion.kode_kriteria] ?? ""
                      }
                      onChange={(event) =>
                        updateScore(
                          criterion.kode_kriteria,
                          event.target.value
                        )
                      }
                      className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
                    >
                      <option value="">Pilih nilai</option>
                      {criterion.skala_list
                        .slice()
                        .sort((a, b) => a.nilai_skala - b.nilai_skala)
                        .map((scale) => (
                          <option
                            key={scale.id_skala}
                            value={scale.nilai_skala}
                          >
                            {scale.nilai_skala}: {scale.keterangan}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">
              Catatan
            </span>
            <textarea
              rows={3}
              value={form.catatan}
              onChange={(event) =>
                updateField("catatan", event.target.value)
              }
              placeholder="Catatan tambahan..."
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
            />
          </label>

          <div className="flex flex-wrap justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={() => setFormOpen(false)}
              className="min-h-11 rounded-lg border border-stone-300 px-4 text-sm font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || criteria.length === 0}
              className="min-h-11 rounded-lg bg-green-900 px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Supplier"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={importOpen}
        onClose={() => !importing && setImportOpen(false)}
        title="Import Data Excel"
        description="Unggah data supplier dari file Excel asli hasil pendataan UMKM."
        size="md"
      >
        <form onSubmit={importExcel} className="space-y-4">
          <div className="rounded-lg border border-stone-200 bg-stone-50 p-4 text-sm text-stone-700">
            <p className="font-semibold">Ketentuan file:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Format file .xlsx.</li>
              <li>Ukuran maksimal 5 MB.</li>
              <li>Memiliki sheet Data_Tawaran.</li>
              <li>Baris kelima berisi header kolom.</li>
              <li>Nilai kriteria menggunakan skala 1 sampai 5.</li>
            </ul>
          </div>

          <label className="block">
            <span className="mb-2 block text-sm font-medium text-stone-700">
              Pilih file Excel
            </span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) =>
                setImportFile(event.target.files?.[0] ?? null)
              }
              className="block w-full text-sm text-stone-700 file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-stone-100 file:px-4 file:font-medium"
            />
          </label>

          {importFile && (
            <p className="text-sm text-stone-600">
              {importFile.name} · {(importFile.size / 1024 / 1024).toFixed(2)} MB
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              disabled={importing}
              onClick={() => setImportOpen(false)}
              className="min-h-11 rounded-lg border border-stone-300 px-4 text-sm"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={importing || !importFile}
              className="min-h-11 rounded-lg bg-green-900 px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {importing ? "Mengimpor..." : "Mulai Import"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={bulkOpen}
        onClose={() => !bulkLoading && setBulkOpen(false)}
        title="Isi Nilai Penilaian Massal"
        description="Mengisi nilai default untuk supplier yang belum memiliki nilai pada kriteria terpilih."
        size="md"
      >
        <form onSubmit={submitBulkDefault} className="space-y-4">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">
              Kriteria
            </span>
            <select
              required
              value={bulkCriterion}
              onChange={(event) => setBulkCriterion(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
            >
              <option value="">Pilih kriteria</option>
              {criteria.map((criterion) => (
                <option
                  key={criterion.id_kriteria}
                  value={criterion.id_kriteria}
                >
                  {criterion.kode_kriteria} · {criterion.nama_kriteria}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-stone-700">
              Nilai Default
            </span>
            <select
              value={bulkScale}
              onChange={(event) => setBulkScale(event.target.value)}
              className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-sm"
            >
              {[1, 2, 3, 4, 5].map((value) => {
                const criterion = criteria.find(
                  (item) => String(item.id_kriteria) === bulkCriterion
                );
                const scale = criterion?.skala_list.find(
                  (item) => item.nilai_skala === value
                );

                return (
                  <option key={value} value={value}>
                    {value}: {scale?.keterangan ?? `Nilai ${value}`}
                  </option>
                );
              })}
            </select>
          </label>

          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            Nilai yang sudah ada tidak akan ditimpa. Fitur ini membantu ketika
            kriteria baru ditambahkan.
          </p>

          <div className="flex justify-end gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              disabled={bulkLoading}
              onClick={() => setBulkOpen(false)}
              className="min-h-11 rounded-lg border border-stone-300 px-4 text-sm"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={bulkLoading || !bulkCriterion}
              className="min-h-11 rounded-lg bg-green-900 px-5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {bulkLoading ? "Memproses..." : "Isi Nilai"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Supplier"
        message={
          deleteTarget
            ? `Yakin ingin menghapus supplier ${deleteTarget.kode_tawaran} (${deleteTarget.barang})? Tindakan ini tidak dapat dibatalkan.`
            : "Yakin ingin menghapus supplier ini?"
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        danger
        loading={deleting}
        onConfirm={deleteSupplier}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </AppShell>
  );
}
