
"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import AppShell from "@/components/AppShell";
import ModalDialog from "@/components/ModalDialog";
import ConfirmDialog from "@/components/ConfirmDialog";

import {
  apiFetch,
  ApiError,
  type Role,
  type UserPublic,
} from "@/lib/api";

import { useAuth } from "@/lib/auth-context";

const ROLE_BADGE: Record<
  Role,
  { background: string; color: string; border: string; label: string }
> = {
  admin: {
    background: "#E7F3EC",
    color: "#14532D",
    border: "#BBF7D0",
    label: "Admin",
  },
  penilai: {
    background: "#F3EFE8",
    color: "#292524",
    border: "#E5E0D8",
    label: "Penilai",
  },
  pimpinan: {
    background: "#FAF9F6",
    color: "#1C1917",
    border: "#78716C",
    label: "Pimpinan UMKM",
  },
};

const EMPTY_FORM = {
  username: "",
  nama_lengkap: "",
  password: "",
  role: "penilai" as Role,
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

function formatDate(value?: string): string {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export default function UsersPage() {
  const { user: currentUser, loading: authLoading } = useAuth();

  const [users, setUsers] = useState<UserPublic[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [pageError, setPageError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserPublic | null>(null);
  const [formError, setFormError] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserPublic | null>(null);

  const loadUsers = useCallback(async () => {
    if (currentUser?.role !== "admin") {
      setUsers([]);
      setLoadingUsers(false);
      return;
    }

    setLoadingUsers(true);
    setPageError("");

    try {
      const data = await apiFetch<UserPublic[]>("/api/users");
      setUsers(data);
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setLoadingUsers(false);
    }
  }, [currentUser?.role]);

  useEffect(() => {
    if (authLoading) return;

    if (currentUser?.role === "admin") {
      void loadUsers();
    } else {
      setUsers([]);
      setLoadingUsers(false);
    }
  }, [authLoading, currentUser?.role, loadUsers]);

  function openCreateModal() {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setSuccessMessage("");
    setModalOpen(true);
  }

  function openEditModal(user: UserPublic) {
    setEditingUser(user);

    setForm({
      username: user.username,
      nama_lengkap: user.nama_lengkap,
      password: "",
      role: user.role,
    });

    setFormError("");
    setSuccessMessage("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setFormError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setFormError("");
    setPageError("");

    const username = form.username.trim().toLowerCase();
    const nama_lengkap = form.nama_lengkap.trim();
    const password = form.password;

    if (!editingUser && username.length < 3) {
      setFormError("Username minimal 3 karakter.");
      return;
    }

    if (
      !editingUser &&
      !/^[a-zA-Z0-9._-]+$/.test(username)
    ) {
      setFormError(
        "Username hanya boleh berisi huruf, angka, titik, garis bawah, atau strip."
      );
      return;
    }

    if (nama_lengkap.length < 2) {
      setFormError("Nama lengkap minimal 2 karakter.");
      return;
    }

    if (!editingUser && password.length < 8) {
      setFormError("Password minimal 8 karakter.");
      return;
    }

    if (editingUser && password.trim() && password.length < 8) {
      setFormError("Password baru minimal 8 karakter.");
      return;
    }

    setSaving(true);

    try {
      if (editingUser) {
        const payload: {
          nama_lengkap: string;
          role: Role;
          password?: string;
        } = {
          nama_lengkap,
          role: form.role,
        };

        // Password hanya dikirim jika pengguna mengisinya.
        if (password.trim()) {
          payload.password = password;
        }

        await apiFetch<UserPublic>(
          `/api/users/${editingUser.id_user}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          }
        );

        setSuccessMessage(
          `Data pengguna ${editingUser.username} berhasil diperbarui.`
        );
      } else {
        await apiFetch<UserPublic>("/api/users", {
          method: "POST",
          body: JSON.stringify({
            username,
            nama_lengkap,
            password,
            role: form.role,
          }),
        });

        setSuccessMessage(
          `Pengguna ${username} berhasil ditambahkan.`
        );
      }

      setModalOpen(false);
      setEditingUser(null);
      setForm(EMPTY_FORM);

      await loadUsers();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function openDeleteDialog(user: UserPublic) {
    setSelectedUser(user);
    setConfirmOpen(true);
    setSuccessMessage("");
    setPageError("");
  }

  function closeDeleteDialog() {
    if (deleting) return;

    setConfirmOpen(false);
    setSelectedUser(null);
  }

  async function handleDelete() {
    if (!selectedUser || deleting) return;

    setDeleting(true);
    setPageError("");
    setSuccessMessage("");

    try {
      await apiFetch<{ message: string }>(
        `/api/users/${selectedUser.id_user}`,
        {
          method: "DELETE",
        }
      );

      setSuccessMessage(
        `Pengguna ${selectedUser.username} berhasil dihapus.`
      );

      setConfirmOpen(false);
      setSelectedUser(null);

      await loadUsers();
    } catch (error) {
      setPageError(getErrorMessage(error));
      setConfirmOpen(false);
      setSelectedUser(null);
    } finally {
      setDeleting(false);
    }
  }

  const totalAdmin = users.filter(
    (user) => user.role === "admin"
  ).length;

  const totalPenilai = users.filter(
    (user) => user.role === "penilai"
  ).length;

  const totalPimpinan = users.filter(
    (user) => user.role === "pimpinan"
  ).length;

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
          onClick={openCreateModal}
          className="min-h-11 rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#163A2C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E4D3B]"
        >
          Tambah Pengguna
        </button>
      </section>

      {pageError && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm leading-6 text-[#991B1B]"
        >
          {pageError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mb-5 rounded-lg border border-[#BBF7D0] bg-[#E7F3EC] p-4 text-sm leading-6 text-[#14532D]"
        >
          {successMessage}
        </div>
      )}

      <section
        aria-label="Ringkasan pengguna"
        className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Total Pengguna</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">
            {loadingUsers ? "…" : users.length}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">Admin</p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">
            {loadingUsers ? "…" : totalAdmin}
          </p>
        </div>

        <div className="rounded-xl border border-[#E5E0D8] bg-white p-5">
          <p className="text-sm text-[#78716C]">
            Penilai & Pimpinan
          </p>
          <p className="mt-2 text-2xl font-bold text-[#1C1917]">
            {loadingUsers
              ? "…"
              : totalPenilai + totalPimpinan}
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-[#E5E0D8] bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-[#E5E0D8] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-bold text-[#1C1917]">
              Daftar Pengguna
            </h2>

            <p className="mt-1 text-sm text-[#78716C]">
              Informasi akun yang terdaftar dalam sistem.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadUsers()}
            disabled={loadingUsers}
            className="min-h-11 rounded-lg border border-[#E5E0D8] px-4 py-2 text-sm font-semibold text-[#57534E] transition hover:bg-[#F3EFE8] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadingUsers ? "Memuat..." : "Muat Ulang"}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <caption className="sr-only">
              Daftar akun pengguna SiPasok beserta peran dan tindakan.
            </caption>

            <thead className="bg-[#F3EFE8] text-xs uppercase tracking-wide text-[#57534E]">
              <tr>
                <th scope="col" className="px-5 py-4">
                  Username
                </th>
                <th scope="col" className="px-5 py-4">
                  Nama Lengkap
                </th>
                <th scope="col" className="px-5 py-4">
                  Peran
                </th>
                <th scope="col" className="px-5 py-4">
                  Dibuat
                </th>
                <th scope="col" className="px-5 py-4">
                  Aksi
                </th>
              </tr>
            </thead>

            <tbody>
              {loadingUsers ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-[#78716C]"
                  >
                    Memuat data pengguna...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-12 text-center text-[#78716C]"
                  >
                    Belum ada pengguna yang terdaftar.
                  </td>
                </tr>
              ) : (
                users.map((item) => {
                  const badge = ROLE_BADGE[item.role];
                  const isOwnAccount =
                    item.id_user === currentUser?.id_user;

                  return (
                    <tr
                      key={item.id_user}
                      className="border-t border-[#E5E0D8] transition hover:bg-[#FAF9F6]"
                    >
                      <th
                        scope="row"
                        className="sticky left-0 bg-white px-5 py-4 font-semibold text-[#1C1917]"
                      >
                        {item.username}
                        {isOwnAccount && (
                          <span className="ml-2 text-xs font-normal text-[#78716C]">
                            (Anda)
                          </span>
                        )}
                      </th>

                      <td className="px-5 py-4 text-[#57534E]">
                        {item.nama_lengkap}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className="inline-flex rounded-full border px-3 py-1 text-xs font-semibold"
                          style={{
                            backgroundColor: badge.background,
                            color: badge.color,
                            borderColor: badge.border,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-[#57534E]">
                        {formatDate(item.created_at)}
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="min-h-11 rounded-lg border border-[#E5E0D8] px-3 py-2 text-xs font-semibold text-[#1E4D3B] transition hover:bg-[#E7F3EC]"
                            aria-label={`Edit pengguna ${item.username}`}
                          >
                            Edit
                          </button>

                          {isOwnAccount ? (
                            <span
                              className="inline-flex min-h-11 items-center rounded-lg bg-[#F3EFE8] px-3 py-2 text-xs font-semibold text-[#78716C]"
                              title="Akun yang sedang digunakan tidak dapat dihapus."
                            >
                              Akun aktif
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openDeleteDialog(item)}
                              className="min-h-11 rounded-lg border border-[#FECACA] px-3 py-2 text-xs font-semibold text-[#991B1B] transition hover:bg-[#FEF2F2]"
                              aria-label={`Hapus pengguna ${item.username}`}
                            >
                              Hapus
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

      <ModalDialog
        open={modalOpen}
        onClose={closeModal}
        title={
          editingUser
            ? `Edit Pengguna: ${editingUser.username}`
            : "Tambah Pengguna Baru"
        }
        description={
          editingUser
            ? "Perbarui informasi dan hak akses akun pengguna."
            : "Masukkan informasi untuk membuat akun pengguna baru."
        }
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          {formError && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm leading-6 text-[#991B1B]"
            >
              {formError}
            </div>
          )}

          {!editingUser && (
            <div>
              <label
                htmlFor="user-username"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                Username
              </label>

              <input
                id="user-username"
                name="username"
                type="text"
                required
                minLength={3}
                maxLength={50}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                value={form.username}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    username: event.target.value,
                  }))
                }
                placeholder="Contoh: penilai01"
                disabled={saving}
                className="min-h-12 w-full rounded-lg border border-[#78716C] px-4 py-3 text-base text-[#1C1917] outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/15"
              />

              <p className="mt-1 text-xs text-[#78716C]">
                Gunakan minimal 3 karakter. Huruf, angka, titik,
                garis bawah, dan strip diperbolehkan.
              </p>
            </div>
          )}

          {editingUser && (
            <div>
              <label
                htmlFor="user-username-readonly"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                Username
              </label>

              <input
                id="user-username-readonly"
                value={editingUser.username}
                readOnly
                className="min-h-12 w-full rounded-lg border border-[#E5E0D8] bg-[#F3EFE8] px-4 py-3 text-base text-[#78716C]"
              />

              <p className="mt-1 text-xs text-[#78716C]">
                Username tidak dapat diubah setelah akun dibuat.
              </p>
            </div>
          )}

          <div>
            <label
              htmlFor="user-nama"
              className="mb-2 block text-sm font-semibold text-[#1C1917]"
            >
              Nama Lengkap
            </label>

            <input
              id="user-nama"
              name="nama_lengkap"
              type="text"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
              value={form.nama_lengkap}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  nama_lengkap: event.target.value,
                }))
              }
              placeholder="Masukkan nama lengkap"
              disabled={saving}
              className="min-h-12 w-full rounded-lg border border-[#78716C] px-4 py-3 text-base text-[#1C1917] outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/15"
            />
          </div>

          <div>
            <label
              htmlFor="user-role"
              className="mb-2 block text-sm font-semibold text-[#1C1917]"
            >
              Peran Pengguna
            </label>

            <select
              id="user-role"
              name="role"
              required
              value={form.role}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  role: event.target.value as Role,
                }))
              }
              disabled={saving}
              className="min-h-12 w-full rounded-lg border border-[#78716C] bg-white px-4 py-3 text-base text-[#1C1917] outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/15"
            >
              <option value="admin">Admin</option>
              <option value="penilai">Penilai</option>
              <option value="pimpinan">Pimpinan UMKM</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="user-password"
              className="mb-2 block text-sm font-semibold text-[#1C1917]"
            >
              Password {editingUser ? "(Opsional)" : ""}
            </label>

            <input
              id="user-password"
              name="password"
              type="password"
              required={!editingUser}
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              value={form.password}
              onChange={(event) =>
                setForm((previous) => ({
                  ...previous,
                  password: event.target.value,
                }))
              }
              placeholder={
                editingUser
                  ? "Kosongkan jika tidak ingin mengganti"
                  : "Minimal 8 karakter"
              }
              disabled={saving}
              className="min-h-12 w-full rounded-lg border border-[#78716C] px-4 py-3 text-base text-[#1C1917] outline-none focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/15"
            />

            {editingUser && (
              <p className="mt-1 text-xs leading-5 text-[#78716C]">
                Password lama tetap digunakan jika kolom ini
                dikosongkan.
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-3 border-t border-[#E5E0D8] pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={closeModal}
              disabled={saving}
              className="min-h-11 rounded-lg border border-[#E5E0D8] px-5 py-3 text-sm font-semibold text-[#57534E] transition hover:bg-[#F3EFE8] disabled:opacity-50"
            >
              Batal
            </button>

            <button
              type="submit"
              disabled={saving}
              className="min-h-11 rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#163A2C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving
                ? "Menyimpan..."
                : editingUser
                  ? "Simpan Perubahan"
                  : "Tambah Pengguna"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ConfirmDialog
        open={confirmOpen}
        title="Hapus Pengguna?"
        message={
          selectedUser
            ? `Apakah kamu yakin ingin menghapus akun "${selectedUser.username}"? Tindakan ini tidak dapat dibatalkan.`
            : "Apakah kamu yakin ingin menghapus pengguna ini?"
        }
        confirmText="Ya, Hapus"
        cancelText="Batal"
        loading={deleting}
        danger
        onConfirm={handleDelete}
        onCancel={closeDeleteDialog}
      />
    </AppShell>
  );
}
