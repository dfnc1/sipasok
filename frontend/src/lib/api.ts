
/* =========================================================
   SiPasok - API Client
   Komunikasi frontend Next.js dengan backend FastAPI
   ========================================================= */

// =========================================================
// 1. BASE URL DAN TOKEN
// =========================================================

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

export const TOKEN_STORAGE_KEY = "sipasok_access_token";

// =========================================================
// 2. TIPE DATA DASAR
// =========================================================

export type Role = "admin" | "penilai" | "pimpinan";

export type LabelSPK = "Utama" | "Cadangan" | "Skip";

export type JenisKriteria = "benefit" | "cost";

export interface UserPublic {
  id_user: number;
  username: string;
  nama_lengkap: string;
  role: Role;
  created_at?: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: UserPublic;
}

// =========================================================
// 3. TIPE KRITERIA DAN SKALA
// =========================================================

export interface SkalaOut {
  id_skala: number;
  id_kriteria?: number;
  nilai_skala: number;
  keterangan: string;
}

export interface KriteriaOut {
  id_kriteria: number;
  kode_kriteria: string;
  nama_kriteria: string;
  jenis: JenisKriteria;
  bobot: number;
  justifikasi: string | null;
  is_active: boolean;
  skala_list: SkalaOut[];
}

// =========================================================
// 4. TIPE HASIL WEIGHTED PRODUCT
// =========================================================

export interface KriteriaNormInfo {
  kode_kriteria: string;
  nama_kriteria: string;
  jenis: JenisKriteria;
  bobot: number;
  bobot_norm: number;
}

export interface WPItemOut {
  id_alternatif: number;
  kode_tawaran: string;
  umkm_asal: string | null;
  barang: string;
  kode_supplier: string | null;
  nilai_kriteria: Record<string, number>;
  vektor_s: number;
  vektor_v: number;
  peringkat: number;
  label_spk: LabelSPK;
  keputusan_manual: LabelSPK | null;
}

export interface WPHasilResponse {
  kriteria_aktif: KriteriaNormInfo[];
  ringkasan_label: Record<LabelSPK, number>;
  sum_vektor_v: number;
  items: WPItemOut[];
}

// =========================================================
// 5. TIPE ALTERNATIF / SUPPLIER
// =========================================================

export interface AlternatifOut {
  id_alternatif: number;
  kode_tawaran: string;
  umkm_asal: string | null;
  barang: string;
  kode_supplier: string | null;
  catatan: string | null;
  keputusan_manual: LabelSPK | null;
  nilai_kriteria: Record<string, number>;
  created_at?: string;
}

export interface ImportExcelSummary {
  message?: string;
  total_imported?: number;
  total_alternatif?: number;
  total_kriteria?: number;
  [key: string]: unknown;
}

// =========================================================
// 6. TIPE EVALUASI MACHINE LEARNING
// =========================================================

export interface ClassMetricOut {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface EvaluasiModelOut {
  id_evaluasi: number;
  nama_model: string;
  split_ratio: string;
  random_state: number;
  akurasi: number;
  precision_macro: number;
  recall_macro: number;
  f1_macro: number;
  per_class_metrics: Record<string, ClassMetricOut>;
  confusion_matrix: number[][];
  classes: string[];
  akurasi_vs_manual: number | null;
  manual_count: number;
  feature_codes: string[];
  is_active_model: boolean;
  trained_at: string;
}

export interface ManualComparisonRow {
  kode_tawaran: string;
  umkm_asal: string | null;
  barang: string;
  label_spk: string;
  keputusan_manual: string;
  prediksi_model: string;
  cocok: boolean;
}

export interface EvaluasiListResponse {
  active_model: EvaluasiModelOut | null;
  items: EvaluasiModelOut[];
  manual_comparison: ManualComparisonRow[];
  manual_match_count: number;
  manual_total_count: number;
  manual_accuracy: number | null;
}

// =========================================================
// 7. TIPE SIMULASI NIM
// =========================================================

export interface SimulasiNIMModelResult {
  nama_model: string;
  akurasi: number;
  precision_macro: number;
  recall_macro: number;
  f1_macro: number;
  per_class_metrics: Record<string, ClassMetricOut>;
  confusion_matrix: number[][];
  classes: string[];
}

export interface SimulasiNIMResponse {
  nim_last4: string;
  random_state: number;
  split_ratio: string;
  train_size: number;
  test_size: number;
  feature_codes: string[];
  models: SimulasiNIMModelResult[];
}

// =========================================================
// 8. TIPE PREDIKSI
// =========================================================

export interface PredictResponse {
  label_prediksi: LabelSPK;
  probabilitas: Record<string, number>;
  model_aktif: string;
  split_ratio: string;
  feature_codes: string[];
}

export interface PredictRequest {
  nilai_kriteria: Record<string, number>;
}

// =========================================================
// 9. ERROR API
// =========================================================

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

// =========================================================
// 10. PENYIMPANAN TOKEN
// =========================================================

export function getStoredToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") {
    return;
  }

  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

// =========================================================
// 11. MEMBACA PESAN ERROR BACKEND
// =========================================================

function getErrorMessage(
  payload: unknown,
  fallback: string
): string {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "detail" in payload
  ) {
    const detail = (payload as { detail: unknown }).detail;

    if (typeof detail === "string") {
      return detail;
    }

    if (Array.isArray(detail) && detail.length > 0) {
      const firstError = detail[0];

      if (
        typeof firstError === "object" &&
        firstError !== null &&
        "msg" in firstError &&
        typeof firstError.msg === "string"
      ) {
        return firstError.msg;
      }
    }
  }

  return fallback;
}

// =========================================================
// 12. FUNGSI UTAMA REQUEST API
// =========================================================

type ApiRequestOptions = RequestInit & {
  skipAuthRedirect?: boolean;
};

export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const {
    skipAuthRedirect = false,
    headers: customHeaders,
    ...requestOptions
  } = options;

  const headers = new Headers(customHeaders);

  const token = getStoredToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (
    requestOptions.body &&
    !(requestOptions.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestOptions,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "Tidak dapat terhubung ke server SiPasok. Periksa apakah backend FastAPI sedang berjalan."
    );
  }

  if (response.status === 401) {
    setStoredToken(null);

    if (
      !skipAuthRedirect &&
      typeof window !== "undefined" &&
      window.location.pathname !== "/login"
    ) {
      window.location.replace("/login");
    }

    throw new ApiError(
      401,
      "Sesi login tidak valid atau sudah kedaluwarsa. Silakan login kembali."
    );
  }

  if (!response.ok) {
    let payload: unknown = null;

    try {
      payload = await response.json();
    } catch {
      // Respons backend bukan JSON.
    }

    throw new ApiError(
      response.status,
      getErrorMessage(
        payload,
        `Permintaan gagal dengan status ${response.status}.`
      )
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const responseText = await response.text();

  if (!responseText) {
    return undefined as T;
  }

  try {
    return JSON.parse(responseText) as T;
  } catch {
    throw new ApiError(
      response.status,
      "Server mengirim respons yang bukan JSON valid."
    );
  }
}

// =========================================================
// 13. DOWNLOAD FILE DARI BACKEND
// =========================================================

export async function apiDownload(
  path: string,
  filename: string
): Promise<void> {
  const headers = new Headers();
  const token = getStoredToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: "GET",
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "Tidak dapat terhubung ke server untuk mengunduh file."
    );
  }

  if (response.status === 401) {
    setStoredToken(null);

    if (
      typeof window !== "undefined" &&
      window.location.pathname !== "/login"
    ) {
      window.location.replace("/login");
    }

    throw new ApiError(
      401,
      "Sesi login berakhir. Silakan login kembali."
    );
  }

  if (!response.ok) {
    let payload: unknown = null;

    try {
      payload = await response.json();
    } catch {
      // Respons bukan JSON.
    }

    throw new ApiError(
      response.status,
      getErrorMessage(
        payload,
        `Gagal mengunduh file. Status ${response.status}.`
      )
    );
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
