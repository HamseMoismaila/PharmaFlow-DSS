import { GitBranch } from 'lucide-react';
import { Badge } from '@/components/ui';
import { cn, fmtNum2 } from '@/lib/utils';
import type { QuadrantRouting } from '@/types/pharmaflow';

interface QuadrantRoutingGridProps {
  quadrants: QuadrantRouting[];
  thresholds: { adi: number; cv2: number };
  activeQuadrant: string;
  onSelectQuadrant: (quadrant: string) => void;
}

const QUADRANT_RULES: Record<string, { rule: string; tone: 'success' | 'warning' | 'info' | 'critical' }> = {
  Smooth: { rule: 'ADI < 1.32 · CV² < 0.49', tone: 'success' },
  Erratic: { rule: 'ADI < 1.32 · CV² ≥ 0.49', tone: 'warning' },
  Intermittent: { rule: 'ADI ≥ 1.32 · CV² < 0.49', tone: 'info' },
  Lumpy: { rule: 'ADI ≥ 1.32 · CV² ≥ 0.49', tone: 'critical' },
};

export function QuadrantRoutingGrid({
  quadrants,
  thresholds,
  activeQuadrant,
  onSelectQuadrant,
}: QuadrantRoutingGridProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-[#0C3B66]" />
          <h2 className="text-[13px] font-semibold text-[#0F172A]">
            Syntetos–Boylan Quadrant-to-Model Routing
          </h2>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-[#64748B] tabular-nums">
          <span>
            Thresholds: <strong className="text-[#0F172A]">ADI = {fmtNum2(thresholds.adi)}</strong> ·{' '}
            <strong className="text-[#0F172A]">CV² = {fmtNum2(thresholds.cv2)}</strong>
          </span>
          {activeQuadrant !== 'all' ? (
            <button
              type="button"
              onClick={() => onSelectQuadrant('all')}
              className="text-[#0C3B66] font-medium hover:underline"
            >
              Clear filter
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {quadrants.map((q) => {
          const isSelected = activeQuadrant.toLowerCase() === q.quadrant.toLowerCase();
          const meta = QUADRANT_RULES[q.quadrant] ?? {
            rule: `ADI ${thresholds.adi} / CV² ${thresholds.cv2}`,
            tone: 'default' as const,
          };

          return (
            <button
              key={q.quadrant}
              type="button"
              onClick={() => onSelectQuadrant(isSelected ? 'all' : q.quadrant)}
              className={cn(
                'text-left rounded-lg border bg-white p-3.5 transition-all shadow-card',
                isSelected
                  ? 'border-[#0C3B66] ring-2 ring-[#0C3B66]/15 bg-[#EEF4F9]/55'
                  : 'border-[#E2E8F0] hover:border-[#0C3B66]/35',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Badge variant={meta.tone} dot>
                    {q.quadrant}
                  </Badge>
                  <span className="text-[11px] text-[#64748B] tabular-nums">{q.sku_count} SKUs</span>
                </div>
                <span className="rounded bg-[#0C3B66] px-2 py-0.5 text-[10px] font-medium text-white">
                  {q.recommended_model}
                </span>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-2 text-[11px] text-[#64748B] tabular-nums">
                <span>{meta.rule}</span>
                <span>
                  RMSSE <strong className="text-[#0F172A]">{fmtNum2(q.avg_rmsse)}</strong>
                </span>
              </div>

              <p className="mt-1.5 text-[11px] text-[#64748B] line-clamp-2 leading-relaxed">
                {q.rationale}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
