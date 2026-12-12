"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import AppShell from "@/components/AppShell";
import ConfirmDialog from "@/components/ConfirmDialog";
import ModalDialog from "@/components/ModalDialog";
import {
  apiFetch,
  ApiError,
  type JenisKriteria,
  type KriteriaOut,
  type SkalaOut,
} from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

const DEFAULT_SKALA: Record<number, string> = {
  1: "Sangat kurang",
  2: "Kurang",
  3: "Cukup",
  4: "Baik",
  5: "Sangat baik",
};

const SCALE_VALUES = [1, 2, 3, 4, 5] as const;

interface DeleteKriteriaResponse {
  action: "deleted" | "deactivated" | string;
  message: string;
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

export default function KriteriaPage() {
  const { user, loading: authLoading } = useAuth();
  const isAdmin = user?.role === "admin";
  const captionId = useId();

  const [kriteria, setKriteria] = useState<KriteriaOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // State modal tambah / edit kriteria
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<KriteriaOut | null>(null);
  const [kode, setKode] = useState("");
  const [nama, setNama] = useState("");
  const [jenis, setJenis] = useState<JenisKriteria>("benefit");
  const [bobot, setBobot] = useState("3");
  const [justifikasi, setJustifikasi] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [skalaInputs, setSkalaInputs] = useState<Record<number, string>>({
    ...DEFAULT_SKALA,
  });
  const [formError, setFormError] = useState("");
  const [savingForm, setSavingForm] = useState(false);

  // State modal skala 1-5
  const [scaleTarget, setScaleTarget] = useState<KriteriaOut | null>(null);
  const [scaleDrafts, setScaleDrafts] = useState<Record<number, string>>({});
  const [scaleError, setScaleError] = useState("");
  const [savingScale, setSavingScale] = useState(false);

  // State dialog konfirmasi hapus / nonaktifkan
  const [deleteTarget, setDeleteTarget] = useState<KriteriaOut | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadKriteria = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiFetch<KriteriaOut[]>("/api/kriteria", {
        method: "GET",
      });
      setKriteria(data);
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
    void loadKriteria();
  }, [authLoading, user, loadKriteria]);

  const activeKriteria = useMemo(
    () => kriteria.filter((item) => item.is_active),
    [kriteria]
  );

  const totalBobot = useMemo(
    () => activeKriteria.reduce((sum, item) => sum + item.bobot, 0),
    [activeKriteria]
  );

  const sortedScaleList = useMemo<SkalaOut[]>(() => {
    if (!scaleTarget) {
      return [];
    }
    return [...scaleTarget.skala_list].sort(
      (a, b) => a.nilai_skala - b.nilai_skala
    );
  }, [scaleTarget]);

  function openCreateModal() {
    setEditing(null);
    setKode(`C${kriteria.length + 1}`);
    setNama("");
    setJenis("benefit");
    setBobot("3");
    setJustifikasi("");
    setIsActive(true);
    setSkalaInputs({ ...DEFAULT_SKALA });
    setFormError("");
    setFormOpen(true);
  }

  function openEditModal(item: KriteriaOut) {
    setEditing(item);
    setKode(item.kode_kriteria);
    setNama(item.nama_kriteria);
    setJenis(item.jenis);
    setBobot(String(item.bobot));
    setJustifikasi(item.justifikasi ?? "");
    setIsActive(item.is_active);
    setFormError("");
    setFormOpen(true);
  }

  function closeFormModal() {
    if (savingForm) {
      return;
    }
    setFormOpen(false);
    setEditing(null);
    setFormError("");
  }

  function openScaleModal(item: KriteriaOut) {
    const initialDrafts: Record<number, string> = {};
    for (const skala of item.skala_list) {
      initialDrafts[skala.id_skala] = skala.keterangan;
    }
    setScaleTarget(item);
    setScaleDrafts(initialDrafts);
    setScaleError("");
  }

  function closeScaleModal() {
    if (savingScale) {
      return;
    }
    setScaleTarget(null);
    setScaleDrafts({});
    setScaleError("");
  }

  async function handleSaveKriteria(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    setError("");

    const trimmedKode = kode.trim().toUpperCase();
    const trimmedNama = nama.trim();
    const parsedBobot = Number(bobot);

    if (!editing && trimmedKode.length < 2) {
      setFormError("Kode kriteria minimal 2 karakter (misalnya C7).");
      return;
    }
    if (trimmedNama.length < 2) {
      setFormError("Nama kriteria minimal 2 karakter.");
      return;
    }
    if (!Number.isFinite(parsedBobot) || parsedBobot <= 0) {
      setFormError("Bobot kepentingan harus lebih besar dari 0.");
      return;
    }

    if (!editing) {
      for (const nilai of SCALE_VALUES) {
        if (!(skalaInputs[nilai] ?? "").trim()) {
          setFormError(`Keterangan skala ${nilai} wajib diisi.`);
          return;
        }
      }
    }

    setSavingForm(true);
    try {
      if (editing) {
        await apiFetch<KriteriaOut>(`/api/kriteria/${editing.id_kriteria}`, {
          method: "PUT",
          body: JSON.stringify({
            nama_kriteria: trimmedNama,
            jenis,
            bobot: parsedBobot,
            justifikasi: justifikasi.trim(),
            is_active: isActive,
          }),
        });
        const updatedKode = editing.kode_kriteria;
        setFormOpen(false);
        setEditing(null);
        await loadKriteria();
        setNotice(
          `Kriteria ${updatedKode} diperbarui. Buka Hasil SPK WP lalu klik Hitung Ulang WP.`
        );
      } else {
        await apiFetch<KriteriaOut>("/api/kriteria", {
          method: "POST",
          body: JSON.stringify({
            kode_kriteria: trimmedKode,
            nama_kriteria: trimmedNama,
            jenis,
            bobot: parsedBobot,
            justifikasi: justifikasi.trim() || null,
            is_active: isActive,
            skala: SCALE_VALUES.map((nilai) => ({
              nilai_skala: nilai,
              keterangan: (skalaInputs[nilai] ?? "").trim(),
            })),
          }),
        });
        setFormOpen(false);
        await loadKriteria();
        setNotice(
          `Kriteria ${trimmedKode} dan skala 1-5 tersimpan. Lanjut isi nilainya lewat Isi Nilai Massal di Data Supplier.`
        );
      }
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSavingForm(false);
    }
  }

  async function handleSaveScale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scaleTarget || !isAdmin) {
      return;
    }

    setScaleError("");
    setNotice("");
    setError("");

    const changedItems: Array<{ id_skala: number; keterangan: string }> = [];

    for (const s of sortedScaleList) {
      const nextValue = (scaleDrafts[s.id_skala] ?? "").trim();
      if (!nextValue) {
        setScaleError(`Keterangan skala ${s.nilai_skala} tidak boleh kosong.`);
        return;
      }
      if (nextValue !== s.keterangan) {
        changedItems.push({
          id_skala: s.id_skala,
          keterangan: nextValue,
        });
      }
    }

    if (changedItems.length === 0) {
      setScaleTarget(null);
      setScaleDrafts({});
      return;
    }

    setSavingScale(true);
    try {
      for (const item of changedItems) {
        await apiFetch<SkalaOut>(`/api/skala/${item.id_skala}`, {
          method: "PUT",
          body: JSON.stringify({
            keterangan: item.keterangan,
          }),
        });
      }
      const targetKode = scaleTarget.kode_kriteria;
      setScaleTarget(null);
      setScaleDrafts({});
      await loadKriteria();
      setNotice(`Keterangan skala ${targetKode} berhasil diperbarui.`);
    } catch (err) {
      setScaleError(getErrorMessage(err));
    } finally {
      setSavingScale(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) {
      return;
    }

    setDeleting(true);
    setError("");
    setNotice("");
    try {
      const res = await apiFetch<DeleteKriteriaResponse>(
        `/api/kriteria/${deleteTarget.id_kriteria}`,
        {
          method: "DELETE",
        }
      );
      setDeleteTarget(null);
      await loadKriteria();
      setNotice(res.message);
    } catch (err) {
      setError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  function formatBobotNorm(item: KriteriaOut): string {
    if (!item.is_active || totalBobot <= 0) {
      return "-";
    }
    const percent = (item.bobot / totalBobot) * 100;
    const sign = item.jenis === "cost" ? "-" : "+";
    return `${sign}${percent.toFixed(1)}%`;
  }

  return (
    <AppShell
      title="Kriteria, Skala 1-5 & Bobot"
      subtitle="Atur kriteria penilaian, jenis cost/benefit, bobot narasumber, dan keterangan skala."
      allowedRoles={["admin", "penilai", "pimpinan"]}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E5E0D8] bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#57534E]">
          <span>
            Kriteria aktif:{" "}
            <strong className="font-mono-num font-semibold text-[#1C1917]">
              {activeKriteria.length}
            </strong>
          </span>
          <span>
            Total bobot:{" "}
            <strong className="font-mono-num font-semibold text-[#1C1917]">
              {totalBobot.toFixed(2)}
            </strong>
          </span>
          <Link
            href="/spk-wp"
            className="inline-flex min-h-[44px] items-center font-medium text-[#1E4D3B] underline underline-offset-2 hover:text-[#163A2C]"
          >
            Ke Hasil SPK WP
          </Link>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#163A2C]"
          >
            Tambah Kriteria
          </button>
        )}
      </div>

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

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-scroll overflow-x-auto rounded-[10px] border border-[#E5E0D8] bg-white"
      >
        <table className="ledger-table w-full min-w-[780px] border-collapse text-left text-sm">
          <caption id={captionId} className="sr-only">
            Daftar kriteria penilaian supplier, jenis, bobot, justifikasi,
            status, dan aksi skala 1-5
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
                Nama kriteria
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Jenis
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-right"
              >
                Bobot
              </th>
              <th
                scope="col"
                className="whitespace-nowrap px-4 py-3 text-right"
              >
                Bobot norm
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3">
                Justifikasi narasumber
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
                  colSpan={8}
                  className="px-4 py-10 text-center text-sm text-[#57534E]"
                >
                  Memuat daftar kriteria...
                </td>
              </tr>
            ) : kriteria.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-sm text-[#57534E]"
                >
                  Belum ada kriteria. Impor file Excel di Data Supplier atau
                  tambah kriteria baru.
                </td>
              </tr>
            ) : (
              kriteria.map((item) => (
                <tr
                  key={item.id_kriteria}
                  className="bg-white transition-colors hover:bg-[#FAF9F6]"
                >
                  <th
                    scope="row"
                    className="sticky-col sticky left-0 z-10 whitespace-nowrap bg-white px-4 py-3 font-mono-num text-sm font-semibold text-[#1C1917]"
                  >
                    {item.kode_kriteria}
                  </th>
                  <td className="px-4 py-3 font-medium text-[#1C1917]">
                    {item.nama_kriteria}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="inline-flex items-center rounded-[6px] bg-[#F3EFE8] px-2.5 py-1 text-xs font-medium text-[#292524]">
                      {item.jenis}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                    {item.bobot.toFixed(2)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-mono-num text-[#1C1917]">
                    {formatBobotNorm(item)}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-xs leading-5 text-[#57534E]">
                    {item.justifikasi || "-"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {item.is_active ? (
                      <span className="inline-flex items-center rounded-[6px] bg-[#E7F3EC] px-2.5 py-1 text-xs font-medium text-[#14532D]">
                        Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-[6px] bg-[#F3EFE8] px-2.5 py-1 text-xs font-medium text-[#57534E]">
                        Nonaktif
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => openScaleModal(item)}
                        className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[8px] border border-[#78716C] bg-white px-3 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE8]"
                      >
                        Skala 1-5
                      </button>

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[8px] border border-[#78716C] bg-white px-3 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE8]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="inline-flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-[8px] border border-[#991B1B] bg-white px-3 text-xs font-medium text-[#7F1D1D] transition-colors hover:bg-[#FEE2E2]"
                          >
                            Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Tambah / Edit Kriteria */}
      <ModalDialog
        open={formOpen}
        onClose={closeFormModal}
        title={
          editing
            ? `Edit Kriteria ${editing.kode_kriteria}`
            : "Tambah Kriteria Baru dan Skala 1-5"
        }
        size="md"
      >
        <form onSubmit={handleSaveKriteria} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECACA] bg-[#FEE2E2] px-3 py-2.5 text-sm text-[#7F1D1D]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="kriteria-kode"
                className="mb-1.5 block text-sm font-medium text-[#1C1917]"
              >
                Kode kriteria *
              </label>
              <input
                id="kriteria-kode"
                type="text"
                required
                disabled={Boolean(editing)}
                value={kode}
                onChange={(e) => setKode(e.target.value)}
                maxLength={10}
                className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 font-mono-num text-sm text-[#1C1917] disabled:bg-[#FAF9F6]"
              />
            </div>

            <div>
              <label
                htmlFor="kriteria-bobot"
                className="mb-1.5 block text-sm font-medium text-[#1C1917]"
              >
                Bobot kepentingan (&gt; 0) *
              </label>
              <input
                id="kriteria-bobot"
                type="number"
                step="0.1"
                min="0.1"
                required
                value={bobot}
                onChange={(e) => setBobot(e.target.value)}
                className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 font-mono-num text-sm text-[#1C1917]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="kriteria-nama"
              className="mb-1.5 block text-sm font-medium text-[#1C1917]"
            >
              Nama kriteria *
            </label>
            <input
              id="kriteria-nama"
              type="text"
              required
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              maxLength={100}
              placeholder="Contoh: Kebersihan Kemasan"
              className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 text-sm text-[#1C1917]"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
            <div>
              <label
                htmlFor="kriteria-jenis"
                className="mb-1.5 block text-sm font-medium text-[#1C1917]"
              >
                Jenis atribut *
              </label>
              <select
                id="kriteria-jenis"
                value={jenis}
                onChange={(e) => setJenis(e.target.value as JenisKriteria)}
                className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 text-sm text-[#1C1917]"
              >
                <option value="benefit">
                  benefit (semakin besar semakin baik)
                </option>
                <option value="cost">cost (semakin kecil semakin baik)</option>
              </select>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] px-3 py-2 text-sm font-medium text-[#1C1917]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[#1E4D3B]"
              />
              Aktif dihitung SPK &amp; ML
            </label>
          </div>

          <div>
            <label
              htmlFor="kriteria-justifikasi"
              className="mb-1.5 block text-sm font-medium text-[#1C1917]"
            >
              Justifikasi narasumber
            </label>
            <textarea
              id="kriteria-justifikasi"
              rows={2}
              value={justifikasi}
              onChange={(e) => setJustifikasi(e.target.value)}
              placeholder="Alasan bobot atau penentuan kriteria dari wawancara UMKM"
              className="w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 text-sm text-[#1C1917]"
            />
          </div>

          {!editing && (
            <fieldset className="space-y-2.5 rounded-[10px] border border-[#E5E0D8] bg-[#FAF9F6] p-4">
              <legend className="px-1 text-xs font-semibold text-[#1C1917]">
                Keterangan skala penilaian 1-5 (tabel terpisah)
              </legend>
              {SCALE_VALUES.map((nilai) => (
                <div key={nilai} className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[#E5E0D8] bg-white font-mono-num text-sm font-semibold text-[#1C1917]"
                  >
                    {nilai}
                  </span>
                  <input
                    type="text"
                    required
                    aria-label={`Keterangan skala ${nilai}`}
                    value={skalaInputs[nilai] ?? ""}
                    onChange={(e) =>
                      setSkalaInputs((prev) => ({
                        ...prev,
                        [nilai]: e.target.value,
                      }))
                    }
                    maxLength={150}
                    className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 text-sm text-[#1C1917]"
                  />
                </div>
              ))}
            </fieldset>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeFormModal}
              disabled={savingForm}
              className="min-h-[44px] rounded-[8px] border border-[#78716C] bg-white px-4 py-2 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE8]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingForm}
              className="min-h-[44px] rounded-[8px] bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#163A2C]"
            >
              {savingForm
                ? "Menyimpan..."
                : editing
                  ? "Simpan Perubahan"
                  : "Simpan Kriteria"}
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Modal Skala 1-5 */}
      <ModalDialog
        open={scaleTarget !== null}
        onClose={closeScaleModal}
        title={
          scaleTarget
            ? `Skala 1-5: ${scaleTarget.kode_kriteria} (${scaleTarget.nama_kriteria})`
            : "Skala 1-5"
        }
        description={
          isAdmin
            ? "Ubah arti angka skala 1-5 yang tampil di form penilaian dan Mode Pengguna."
            : "Mode baca: hanya admin yang dapat mengubah keterangan skala penilaian."
        }
        size="md"
      >
        <form onSubmit={handleSaveScale} className="space-y-3">
          {scaleError && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#FECACA] bg-[#FEE2E2] px-3 py-2.5 text-sm text-[#7F1D1D]"
            >
              {scaleError}
            </div>
          )}

          {sortedScaleList.length === 0 ? (
            <p className="text-sm text-[#57534E]">
              Skala penilaian belum tersedia untuk kriteria ini.
            </p>
          ) : (
            <div className="space-y-2.5">
              {sortedScaleList.map((s) => (
                <div key={s.id_skala} className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[8px] border border-[#E5E0D8] bg-[#FAF9F6] font-mono-num text-sm font-semibold text-[#1C1917]"
                  >
                    {s.nilai_skala}
                  </span>
                  <input
                    type="text"
                    required
                    disabled={!isAdmin || savingScale}
                    aria-label={`Keterangan skala ${s.nilai_skala}`}
                    value={scaleDrafts[s.id_skala] ?? ""}
                    onChange={(e) =>
                      setScaleDrafts((prev) => ({
                        ...prev,
                        [s.id_skala]: e.target.value,
                      }))
                    }
                    maxLength={150}
                    className="min-h-[44px] w-full rounded-[8px] border border-[#78716C] bg-white px-3 py-2 text-sm text-[#1C1917] disabled:bg-[#FAF9F6]"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeScaleModal}
              disabled={savingScale}
              className="min-h-[44px] rounded-[8px] border border-[#78716C] bg-white px-4 py-2 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F3EFE8]"
            >
              {isAdmin ? "Batal" : "Tutup"}
            </button>
            {isAdmin && sortedScaleList.length > 0 && (
              <button
                type="submit"
                disabled={savingScale}
                className="min-h-[44px] rounded-[8px] bg-[#1E4D3B] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#163A2C]"
              >
                {savingScale ? "Menyimpan..." : "Simpan Skala"}
              </button>
            )}
          </div>
        </form>
      </ModalDialog>

      {/* Dialog Konfirmasi Hapus / Nonaktifkan */}
      <ConfirmDialog
        open={deleteTarget !== null}
        title={`Hapus atau nonaktifkan ${deleteTarget?.kode_kriteria ?? ""}?`}
        message="Jika kriteria sudah memiliki riwayat penilaian, sistem menonaktifkannya agar data historis tetap aman."
        confirmText="Hapus / Nonaktifkan"
        cancelText="Batal"
        loading={deleting}
        danger
        onCancel={() => {
          if (!deleting) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </AppShell>
  );
}
