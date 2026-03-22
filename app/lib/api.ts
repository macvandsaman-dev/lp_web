const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8000";

const DEFAULT_TIMEOUT_MS = 25_000;

/** Gate + calibration + scan can exceed 25s on small Render instances */
export const HEAVY_API_TIMEOUT_MS = 120_000;

export async function apiGet(path: string, { timeoutMs = DEFAULT_TIMEOUT_MS }: { timeoutMs?: number } = {}) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`API ${res.status}: ${text || res.statusText}`);
    }
    return res.json();
  } catch (e: any) {
    if (e?.name === "AbortError") {
      throw new Error("API request timed out. Please try again or reduce N_paths.");
    }
    throw e;
  } finally {
    clearTimeout(id);
  }
}
