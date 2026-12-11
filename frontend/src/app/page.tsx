
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { useAuth } from "@/lib/auth-context";

export default function Home() {
  const router = useRouter();
  const { user, loading } = useAuth();

  useEffect(() => {
    if (!loading) {
      router.replace(user ? "/spk-wp" : "/login");
    }
  }, [loading, user, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF9F6]">
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E4D3B] text-2xl font-bold text-white">
          S
        </div>

        <h1 className="mt-5 text-xl font-bold text-[#1C1917]">
          SiPasok
        </h1>

        <p className="mt-2 text-sm text-[#57534E]">
          Memeriksa sesi dan mengarahkan pengguna...
        </p>

        <div className="mx-auto mt-5 h-1.5 w-40 overflow-hidden rounded-full bg-[#E5E0D8]">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-[#1E4D3B]" />
        </div>
      </div>
    </main>
  );
}
