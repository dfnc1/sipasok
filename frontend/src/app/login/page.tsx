
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function LoginPage() {
  const router = useRouter();
  const { user, loading, login } = useAuth();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!loading && user) {
      router.replace("/spk-wp");
    }
  }, [loading, user, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitting) return;

    setErrorMessage("");
    setSubmitting(true);

    try {
      await login(username.trim(), password);
      router.replace("/spk-wp");
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(
          error.status === 401
            ? error.message
            : error.status === 0
              ? "Gagal masuk. Pastikan server backend sudah aktif lalu coba lagi."
              : error.message
        );
      } else {
        setErrorMessage(
          "Gagal masuk. Pastikan server backend sudah aktif lalu coba lagi."
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || user) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#FAF9F6] px-4 py-8">
        <p className="text-sm text-[#57534E]" role="status">
          Memeriksa sesi pengguna...
        </p>
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FAF9F6] px-4 py-8">
      <section className="w-full max-w-sm rounded-[10px] border border-[#E5E0D8] border-t-[3px] border-t-[#1E4D3B] bg-white p-6 sm:p-7">
        <header className="mb-7 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#E7F3EC]">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#1E4D3B"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 3.5h11l3 3V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Z" />
              <path d="M15 3.5V7h4" />
              <path d="M8 11h8M8 15h8M8 18h5" />
            </svg>
          </div>

          <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#1C1917]">
            SiPasok
          </h1>

          <p className="mt-2 text-sm leading-6 text-[#57534E]">
            Penilaian dan prediksi supplier bahan baku UMKM makanan.
          </p>
        </header>

        <div className="mb-6">
          <h2 className="text-lg font-bold text-[#1C1917]">
            Masuk ke akun
          </h2>
          <p className="mt-1 text-sm text-[#78716C]">
            Masukkan username dan password Anda.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="mb-5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm leading-6 text-[#991B1B]"
          >
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="username"
              className="mb-2 block text-sm font-semibold text-[#1C1917]"
            >
              Username
            </label>

            <input
              id="username"
              name="username"
              type="text"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              minLength={3}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Username akun"
              disabled={submitting}
              className="min-h-12 w-full rounded-lg border border-[#78716C] bg-white px-4 py-3 text-base text-[#1C1917] outline-none transition placeholder:text-[#A8A29E] focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/15 disabled:bg-[#F5F5F4]"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-semibold text-[#1C1917]"
            >
              Password
            </label>

            <div className="relative">
              <input
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                enterKeyHint="done"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Password akun"
                disabled={submitting}
                className="min-h-12 w-full rounded-lg border border-[#78716C] bg-white px-4 py-3 pr-24 text-base text-[#1C1917] outline-none transition placeholder:text-[#A8A29E] focus:border-[#1E4D3B] focus:ring-2 focus:ring-[#1E4D3B]/15 disabled:bg-[#F5F5F4]"
              />

              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                aria-pressed={showPassword}
                aria-label={
                  showPassword ? "Sembunyikan password" : "Tampilkan password"
                }
                disabled={submitting}
                className="absolute inset-y-0 right-1 flex min-h-11 items-center justify-center rounded-md px-3 text-xs font-semibold text-[#1E4D3B] hover:bg-[#E7F3EC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E4D3B] disabled:opacity-50"
              >
                {showPassword ? "Sembunyikan" : "Tampilkan"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !username.trim() || !password}
            className="min-h-12 w-full rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#163A2C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E4D3B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Memeriksa akun..." : "Masuk"}
          </button>
        </form>

        <footer className="mt-6 border-t border-[#E5E0D8] pt-4 text-center">
          <p className="text-xs leading-6 text-[#78716C]">
            Menu menyesuaikan peran login: Admin, Penilai, atau Pimpinan UMKM.
          </p>
        </footer>
      </section>
    </main>
  );
}
