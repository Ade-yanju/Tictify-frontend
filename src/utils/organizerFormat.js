/* Number, money and status formatting shared by organizer screens. */
export const num = (n) => Number(n || 0).toLocaleString("en-NG");
export const naira = (n) => `₦${num(Math.round(Number(n) || 0))}`;
export function compactNaira(n) {
  const v = Number(n) || 0;
  if (Math.abs(v) >= 1_000_000) return `₦${(v / 1_000_000).toFixed(1)}M`;
  if (Math.abs(v) >= 10_000) return `₦${(v / 1_000).toFixed(1)}K`;
  return naira(v);
}
export const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/* Map any backend status word to one of the four stamp tones. */
export function statusTone(status) {
  const s = String(status || "").toUpperCase();
  if (["LIVE", "PAID", "SUCCESS", "SUCCESSFUL", "COMPLETED", "ACTIVE", "ACCEPTED", "CHECKED_IN", "SCANNED", "APPROVED"].includes(s)) return "is-live";
  if (["ENDED", "FAILED", "EXPIRED", "CANCELLED", "CANCELED", "REJECTED", "REVERSED", "DECLINED", "REVOKED", "DELETED"].includes(s)) return "is-ended";
  if (["DRAFT", "INACTIVE", "ARCHIVED"].includes(s)) return "is-draft";
  return "is-pending";
}
