import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { AbcClass, VedClass } from '@/types/pharmaflow';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const usd0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const num2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const safe = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** $12,345 */
export const fmtUSD = (v: number | null | undefined) => usd0.format(safe(v));
/** $12.34 */
export const fmtUSD2 = (v: number | null | undefined) => usd2.format(safe(v));
/** $1.2M / $45.3K */
export function fmtUSDCompact(v: number | null | undefined) {
  const n = safe(v);
  const a = Math.abs(n);
  if (a >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (a >= 10_000) return `$${(n / 1_000).toFixed(1)}K`;
  return usd0.format(n);
}
export const fmtNum = (v: number | null | undefined) => num0.format(safe(v));
export const fmtNum1 = (v: number | null | undefined) => num1.format(safe(v));
export const fmtNum2 = (v: number | null | undefined) => num2.format(safe(v));
export function fmtCompact(v: number | null | undefined) {
  const n = safe(v);
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return num0.format(n);
}
/** Accepts 0–1 or 0–100 */
export function fmtPct(v: number | null | undefined, digits = 1) {
  let n = safe(v);
  if (Math.abs(n) <= 1 && n !== 0) n *= 100;
  return `${n.toFixed(digits)}%`;
}
export function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
export function fmtDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** ABC-VED 9-cell → service category (I = 99% CSL, II = 95%, III = 90%). */
export function serviceCategory(abc: AbcClass | string, ved: VedClass | string): 'I' | 'II' | 'III' {
  const cell = `${abc}${ved}`.toUpperCase();
  if (['AV', 'AE', 'BV'].includes(cell)) return 'I';
  if (['AD', 'BE', 'CV'].includes(cell)) return 'II';
  return 'III';
}
export const CATEGORY_CSL: Record<'I' | 'II' | 'III', number> = { I: 99, II: 95, III: 90 };
export const CATEGORY_Z: Record<'I' | 'II' | 'III', number> = { I: 2.33, II: 1.645, III: 1.28 };

/** Download a string as a file in the browser. */
export function downloadText(filename: string, content: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCSV(rows: Record<string, unknown>[], columns?: string[]) {
  if (!rows.length) return '';
  const cols = columns ?? Object.keys(rows[0]);
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

/** Chart palette — PharmaFlow Deep Navy + Clinical Teal + restrained semantic accents. */
export const CHART_COLORS = {
  primary: '#0C3B66',
  dark: '#082B4B',
  mid: '#2F8F7F',
  tealDark: '#237A6B',
  light: '#6CB8AB',
  pale: '#EDF7F5',
  tint: '#EEF4F9',
  slate: '#94A3B8',
  slateDark: '#475569',
  positive: '#1F7A63',
  warn: '#D97706',
  crit: '#DC2626',
  grid: '#E2E8F0',
  series: ['#0C3B66', '#2F8F7F', '#3B6E9C', '#5CA89B', '#64748B', '#94A3B8'],
};
