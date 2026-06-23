/**
 * Shared query-parsing helpers used by property listing and saved-search controllers.
 * Duplicated previously in propertyController and savedSearchController.
 */

export function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function toStringArray(v) {
  if (v == null) return [];
  if (Array.isArray(v)) return v.map(String).map((s) => s.trim()).filter(Boolean);
  const s = String(v).trim();
  if (!s) return [];
  if (s.includes(",")) return s.split(",").map((x) => x.trim()).filter(Boolean);
  return [s];
}

export function toNumberOrUndefined(v) {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) return undefined;
  return n;
}

export function toMinorUnits(v) {
  const n = toNumberOrUndefined(v);
  if (n === undefined) return undefined;
  return Math.round(n * 100);
}

export function parseBbox(v) {
  if (!v) return null;
  const s = Array.isArray(v) ? String(v[0] || "") : String(v);
  const parts = s.split(",").map((x) => x.trim()).filter(Boolean);
  if (parts.length !== 4) return null;
  const nums = parts.map(Number);
  if (!nums.every((n) => Number.isFinite(n))) return null;
  const [minLng, minLat, maxLng, maxLat] = nums;
  return { minLng, minLat, maxLng, maxLat };
}
