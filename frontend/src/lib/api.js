const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/$/, "");

export async function apiRequest(path, options = {}) {
  const startedAt = performance.now();
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const latencyMs = Math.round(performance.now() - startedAt);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = { success: false, error: { code: "PARSE_ERROR", message: "Invalid JSON response", status: res.status } };
  }
  return {
    ok: res.ok,
    status: res.status,
    latencyMs,
    data,
  };
}

export function formatRelativeTime(iso) {
  if (!iso) return "just now";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 10) return "just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return date.toLocaleDateString();
}
