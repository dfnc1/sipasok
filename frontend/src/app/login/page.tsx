
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { useAuth } from "@/lib/auth-context";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, login } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!loading && user) {
      router.replace("/spk-wp");
    }
  }, [loading, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setErrorMessage("");
    setSubmitting(true);

    try {
      await login(username.trim(), password);
      router.replace("/spk-wp");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Login gagal. Silakan periksa username dan password."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF9F6]">
        <p className="text-sm text-[#57534E]">
          Memeriksa sesi pengguna...
        </p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF9F6] p-5">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1E4D3B] text-3xl font-bold text-white">
            S
          </div>

          <h1 className="mt-5 text-3xl font-bold text-[#1C1917]">
            SiPasok
          </h1>

          <p className="mt-2 text-sm text-[#57534E]">
            Sistem Pendukung Keputusan Pemilihan Supplier UMKM
          </p>
        </div>

        <section className="rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-[#1C1917]">
            Selamat Datang
          </h2>

          <p className="mt-2 text-sm leading-6 text-[#57534E]">
            Masuk menggunakan akun yang telah terdaftar untuk
            mengakses sistem SiPasok.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5">
            <div>
              <label
                htmlFor="username"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                Username
              </label>

              <input
                id="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder="Masukkan username"
                className="w-full rounded-lg border border-[#E5E0D8] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/10"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-semibold text-[#1C1917]"
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-lg border border-[#E5E0D8] bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/10"
              />
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-lg border border-[#FECACA] bg-[#FEE2E2] p-3 text-sm leading-6 text-[#991B1B]"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#163A2C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Sedang masuk..." : "Masuk ke SiPasok"}
            </button>
          </form>
        </section>

        <p className="mt-6 text-center text-xs leading-6 text-[#78716C]">
          SiPasok · Sistem Informasi Pemilihan Supplier
        </p>

        <div className="mt-3 text-center">
          <Link
            href="/"
            className="text-xs font-medium text-[#1E4D3B] hover:underline"
          >
            Kembali ke halaman utama
          </Link>
        </div>
      </div>
    </main>
  );
}
