import { FlaskConical, Info, Database } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DataOrigin } from '@/types/pharmaflow';

export interface SyntheticBannerProps {
  dataOrigin?: DataOrigin | string;
  mode?: 'academic' | 'simulation';
  message?: string;
  className?: string;
}

export function SyntheticBanner({
  dataOrigin,
  mode = 'academic',
  message,
  className,
}: SyntheticBannerProps) {
  if (mode === 'simulation') {
    return (
      <div
        className={cn(
          'flex items-start gap-2.5 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]',
          className,
        )}
      >
        <FlaskConical className="h-4 w-4 text-[#B45309] shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-[#78350F]">Discrete-Event Simulation Outputs (N = 30 CRN replications, 95% CIs): </span>
          {message ??
            'All policy metrics below represent controlled Monte Carlo stress-test projections over the 365-day FY 2025 replay window — distinct from audited historical wholesaler financial performance.'}
        </div>
      </div>
    );
  }

  const isFallback = dataOrigin === 'mock_fallback';
  const isCustom = dataOrigin === 'uploaded_custom';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs',
        isFallback
          ? 'border-[#FDE68A] bg-[#FFFBEB]/85 text-[#92400E]'
          : 'border-[#DCE9F4] bg-[#EEF4F9]/80 text-[#0C3B66]',
        className,
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isCustom ? (
          <Database className="h-3.5 w-3.5 text-[#2F8F7F] shrink-0" />
        ) : (
          <Info className={cn('h-3.5 w-3.5 shrink-0', isFallback ? 'text-[#B45309]' : 'text-[#0C3B66]')} />
        )}
        <span className="truncate sm:whitespace-normal text-[#1E293B]">
          {message ??
            (isCustom
              ? 'Custom Odoo Dataset Active · Validated in DuckDB Analytical Engine · Berbera–Hargeisa Corridor'
              : 'Academic DSS Prototype · Empirically Calibrated Synthetic Dataset · Somaliland Berbera–Hargeisa Corridor')}
        </span>
      </div>
      <span
        className={cn(
          'shrink-0 rounded border px-2 py-0.5 text-[11px] font-medium tabular-nums',
          isFallback
            ? 'border-[#FDE68A] bg-white text-[#B45309]'
            : 'border-[#CFE0EE] bg-white text-[#0C3B66]',
        )}
      >
        {isFallback ? 'Offline Calibrated Fallback · Seed 42' : isCustom ? 'Uploaded ERP Data' : 'Somali EML 2019 · Seed 42'}
      </span>
    </div>
  );
}
