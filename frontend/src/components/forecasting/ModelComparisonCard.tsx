import { Award, CheckCircle2, Info } from 'lucide-react';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { cn, fmtNum2 } from '@/lib/utils';
import type { ForecastDetailResponse } from '@/types/pharmaflow';

interface ModelComparisonCardProps {
  detail: ForecastDetailResponse;
}

export function ModelComparisonCard({ detail }: ModelComparisonCardProps) {
  const rows = [...(detail.model_comparison ?? [])].sort((a, b) => {
    if (a.is_winner !== b.is_winner) return a.is_winner ? -1 : 1;
    return a.rmsse - b.rmsse;
  });

  const maxRmsse = Math.max(1.2, ...rows.map((r) => r.rmsse));
  const naiveRow = rows.find((r) => r.model_name.toLowerCase().includes('naive'));
  const naiveRmsse = naiveRow?.rmsse ?? 1.0;

  return (
    <Card>
      <CardHeader
        action={
          <Badge variant="brand" dot>
            Winner: {detail.winning_model}
          </Badge>
        }
      >
        <CardTitle>Multi-Model Benchmark Comparison</CardTitle>
        <CardDescription>
          Holdout evaluation across ARIMA/SARIMA, Prophet, XGBoost, SBA, Moving Average, and Naive baselines
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B]">
                <th className="py-2.5 pl-5 pr-3">Forecasting model</th>
                <th className="py-2.5 px-3">RMSSE (lower is better)</th>
                <th className="py-2.5 px-3 text-right">MAE (units/day)</th>
                <th className="py-2.5 px-3 text-right">MASE</th>
                <th className="py-2.5 px-3 text-right">vs. Naive</th>
                <th className="py-2.5 pl-3 pr-5">Routing & benchmark notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {rows.map((row) => {
                const widthPct = Math.min(100, Math.max(8, (row.rmsse / maxRmsse) * 100));
                const gainPct =
                  naiveRmsse > 0 ? ((naiveRmsse - row.rmsse) / naiveRmsse) * 100 : 0;

                return (
                  <tr
                    key={row.model_name}
                    className={cn(
                      'transition-colors',
                      row.is_winner
                        ? 'bg-[#EEF4F9]/75 hover:bg-[#EEF4F9]'
                        : 'hover:bg-[#F6F8FA]',
                    )}
                  >
                    <td className="py-2.5 pl-5 pr-3">
                      <div className="flex items-center gap-2">
                        {row.is_winner ? (
                          <Award className="h-4 w-4 text-[#0C3B66] shrink-0" />
                        ) : (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#CBD5E1] ml-1 shrink-0" />
                        )}
                        <span
                          className={cn(
                            'font-medium whitespace-nowrap',
                            row.is_winner ? 'text-[#0C3B66] font-semibold' : 'text-[#1E293B]',
                          )}
                        >
                          {row.model_name}
                        </span>
                        {row.is_winner ? (
                          <Badge variant="success" className="text-[10px] py-0">
                            Selected
                          </Badge>
                        ) : null}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 min-w-[170px]">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            'w-10 text-right tabular-nums font-semibold',
                            row.is_winner ? 'text-[#0C3B66]' : 'text-[#1E293B]',
                          )}
                        >
                          {fmtNum2(row.rmsse)}
                        </span>
                        <div className="h-1.5 flex-1 rounded-full bg-[#E2E8F0]/70 overflow-hidden">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all',
                              row.is_winner
                                ? 'bg-[#0C3B66]'
                                : row.rmsse <= 1.0
                                ? 'bg-[#2F8F7F]/75'
                                : 'bg-[#CBD5E1]',
                            )}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right tabular-nums text-[#1E293B]">
                      {fmtNum2(row.mae)}
                    </td>

                    <td className="py-2.5 px-3 text-right tabular-nums text-[#1E293B]">
                      {fmtNum2(row.mase)}
                    </td>

                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {row.model_name.toLowerCase().includes('naive') ? (
                        <span className="text-[#94A3B8]">Baseline</span>
                      ) : (
                        <span
                          className={cn(
                            'font-medium',
                            gainPct > 0 ? 'text-[#1F7A63]' : 'text-[#B45309]',
                          )}
                        >
                          {gainPct > 0 ? `−${gainPct.toFixed(1)}%` : `+${Math.abs(gainPct).toFixed(1)}%`}
                        </span>
                      )}
                    </td>

                    <td className="py-2.5 pl-3 pr-5 text-[#64748B] max-w-[260px]">
                      <div className="flex items-center gap-1.5">
                        {row.is_winner ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#2F8F7F] shrink-0" />
                        ) : null}
                        <span className="truncate" title={row.notes}>
                          {row.notes}
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Academic calibration note */}
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-t border-[#F1F5F9] bg-[#F6F8FA]/80 text-[11px] text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-[#0C3B66] shrink-0" />
            Empirically calibrated synthetic benchmark outputs (Seed 42). RMSSE &lt; 1.00 outperforms the seasonal/random-walk Naive baseline.
          </span>
          <span className="hidden sm:inline font-medium text-[#475569] tabular-nums">
            Quadrant: {detail.demand_profile} (ADI {fmtNum2(detail.adi)} · CV² {fmtNum2(detail.cv2)})
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
