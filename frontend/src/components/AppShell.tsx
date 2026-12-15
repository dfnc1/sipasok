
"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import type { Role } from "@/lib/api";

interface AppShellProps {
  title: string;
  subtitle?: string;
  allowedRoles?: Role[];
  children: React.ReactNode;
}

interface NavigationItem {
  label: string;
  href: string;
  icon: string;
  roles: Role[];
}

interface NavigationGroup {
  title: string;
  items: NavigationItem[];
}

const navigationGroups: NavigationGroup[] = [
  {
    title: "SPK & Data",
    items: [
      {
        label: "Hasil SPK WP",
        href: "/spk-wp",
        icon: "▦",
        roles: ["admin", "penilai", "pimpinan"],
      },
      {
        label: "Data Supplier",
        href: "/supplier",
        icon: "▤",
        roles: ["admin", "penilai", "pimpinan"],
      },
      {
        label: "Kriteria & Bobot",
        href: "/kriteria",
        icon: "◈",
        roles: ["admin", "penilai", "pimpinan"],
      },
    ],
  },
  {
    title: "Prediksi ML",
    items: [
      {
        label: "Mode Pengguna",
        href: "/prediksi",
        icon: "⌁",
        roles: ["admin", "penilai", "pimpinan"],
      },
      {
        label: "Evaluasi Model ML",
        href: "/evaluasi-ml",
        icon: "◉",
        roles: ["admin", "pimpinan"],
      },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      {
        label: "Manajemen User",
        href: "/users",
        icon: "♙",
        roles: ["admin"],
      },
    ],
  },
];

export default function AppShell({
  title,
  subtitle,
  allowedRoles,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const shouldReturnFocusRef = useRef(false);

  const hasAccess =
    !allowedRoles ||
    (user !== null && allowedRoles.includes(user.role));

  const closeMobileMenu = () => {
    shouldReturnFocusRef.current = true;
    setMobileMenuOpen(false);
  };

  // Mengembalikan fokus ke tombol Menu setelah drawer ditutup.
  useEffect(() => {
    if (!mobileMenuOpen && shouldReturnFocusRef.current) {
      shouldReturnFocusRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [mobileMenuOpen]);

  // Menutup menu ketika pengguna menekan Escape.
  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMobileMenu();
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileMenuOpen]);

  // Menutup menu ketika layar berubah menjadi desktop.
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        closeMobileMenu();
      }
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF9F6]">
        <p className="text-sm text-[#57534E]">
          Memuat data pengguna...
        </p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FAF9F6] p-6">
        <div className="max-w-md text-center">
          <h1 className="text-xl font-bold text-[#1C1917]">
            Sesi belum tersedia
          </h1>

          <p className="mt-2 text-sm text-[#57534E]">
            Silakan login terlebih dahulu untuk mengakses SiPasok.
          </p>

          <Link
            href="/login"
            className="mt-5 inline-flex rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#163A2C]"
          >
            Ke halaman login
          </Link>
        </div>
      </main>
    );
  }

  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.roles.includes(user.role)
      ),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#1C1917]">
      <a
        href="#main-content"
        className="sr-only z-[100] rounded-lg bg-white p-3 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Lewati navigasi
      </a>

      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Tutup menu"
          onClick={closeMobileMenu}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      <aside
        id="main-navigation"
        aria-label="Sidebar navigasi"
        className={`fixed inset-y-0 left-0 z-50 flex h-[100svh] w-[236px] flex-col overflow-hidden border-r border-[#E5E0D8] bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-20 items-center gap-3 border-b border-[#E5E0D8] px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1E4D3B] text-lg font-bold text-white">
            S
          </div>

          <div>
            <h1 className="text-xl font-bold text-[#1C1917]">
              SiPasok
            </h1>

            <p className="text-[10px] text-[#78716C]">
              SPK Supplier UMKM
            </p>
          </div>
        </div>

        <nav
          aria-label="Navigasi utama"
          className="flex-1 space-y-7 overflow-y-auto px-4 py-6"
        >
          {visibleGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-3 px-3 text-xs font-bold text-[#A8A29E]">
                {group.title}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const active = pathname === item.href;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMobileMenu}
                      aria-current={active ? "page" : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors ${
                        active
                          ? "bg-[#E7F3EC] text-[#14532D]"
                          : "text-[#57534E] hover:bg-[#F3EFE8] hover:text-[#1C1917]"
                      }`}
                    >
                      <span className="flex w-5 justify-center text-lg">
                        {item.icon}
                      </span>

                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-[#E5E0D8] p-4">
          <div className="rounded-xl bg-[#F3EFE8] p-3">
            <p className="text-xs font-semibold text-[#1C1917]">
              Sistem Informasi SiPasok
            </p>

            <p className="mt-1 text-xs leading-5 text-[#78716C]">
              Pemilihan dan evaluasi supplier bahan baku UMKM.
            </p>
          </div>
        </div>
      </aside>

      <div className="min-h-screen lg:pl-[236px]">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-[#E5E0D8] bg-white px-4 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              ref={menuButtonRef}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileMenuOpen}
              aria-controls="main-navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-[#78716C] px-3 py-2 text-lg lg:hidden"
            >
              ☰
            </button>

            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#1C1917]">
                {title}
              </p>

              {subtitle && (
                <p className="hidden truncate text-xs text-[#78716C] sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="ml-3 flex shrink-0 items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="max-w-40 truncate text-sm font-semibold text-[#1C1917]">
                {user.nama_lengkap}
              </p>

              <p className="text-xs capitalize text-[#78716C]">
                {user.role}
              </p>
            </div>

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E7F3EC] text-sm font-bold text-[#14532D]">
              {user.nama_lengkap.charAt(0).toUpperCase()}
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[#78716C] px-3 py-2 text-xs font-semibold text-[#57534E] transition-colors hover:bg-[#F3EFE8] hover:text-[#991B1B]"
              title="Keluar dari aplikasi"
            >
              Keluar
            </button>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl p-5 outline-none md:p-8"
        >
          {hasAccess ? (
            children
          ) : (
            <section className="mx-auto mt-12 max-w-lg rounded-xl border border-[#E5E0D8] bg-white p-8 text-center">
              <div className="text-3xl text-[#991B1B]">!</div>

              <h2 className="mt-4 text-lg font-bold text-[#1C1917]">
                Akses Ditolak
              </h2>

              <p className="mt-2 text-sm leading-6 text-[#57534E]">
                Role akun kamu tidak memiliki izin untuk mengakses halaman ini.
              </p>

              <Link
                href="/spk-wp"
                className="mt-5 inline-flex rounded-lg bg-[#1E4D3B] px-5 py-3 text-sm font-semibold text-white hover:bg-[#163A2C]"
              >
                Kembali ke Hasil SPK
              </Link>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
