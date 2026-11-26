export const naira = (v: number, dp = 2): string => {
  if (!Number.isFinite(v)) return 'n/a';
  const sign = v < 0 ? '−' : '';
  return sign + '₦' + Math.abs(v).toLocaleString('en-NG', { minimumFractionDigits: dp, maximumFractionDigits: dp });
};
export const pct = (fraction: number, dp = 1): string =>
  Number.isFinite(fraction) ? (fraction * 100).toLocaleString('en-NG', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + '%' : 'n/a';
export const int = (v: number) => Math.round(v).toLocaleString('en-NG');
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
