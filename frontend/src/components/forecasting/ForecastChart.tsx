import { useMemo, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Eye, EyeOff, Layers } from 'lucide-react';
import { Badge } from '@/components/ui';
import { CHART_COLORS, fmtDate, fmtNum1 } from '@/lib/utils';
import type { ForecastDetailResponse, ForecastSeriesPoint } from '@/types/pharmaflow';

interface ChartDatum {
  date: string;
  shortDate: string;
  phase: ForecastSeriesPoint['phase'];
  actual: number | null;
  valPredicted: number | null;
  fcPredicted: number | null;
  ciBase: number | null;
  ciRange: number | null;
  lower95: number | null;
  upper95: number | null;
}

interface ForecastChartProps {
  detail: ForecastDetailResponse;
}

function shortAxisDate(iso: string) {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = Number(parts[1]) - 1;
  const d = Number(parts[2]);
  return `${months[m] ?? parts[1]} ${d}`;
}

export function ForecastChart({ detail }: ForecastChartProps) {
  const [showOverlay, setShowOverlay] = useState(true);
  const [showCiBand, setShowCiBand] = useState(true);

  const { chartData, validationStartDate, forecastStartDate } = useMemo(() => {
    const pts = detail.series ?? [];
    let valStart: string | null = null;
    let fcStart: string | null = null;

    // Identify transition indices so lines connect cleanly without visual breaks
    const firstFcIdx = pts.findIndex((p) => p.phase === 'forecast');
    const lastValIdx = firstFcIdx > 0 ? firstFcIdx - 1 : -1;

    const mapped: ChartDatum[] = pts.map((p, idx) => {
      if (p.phase === 'validation' && !valStart) valStart = p.date;
      if (p.phase === 'forecast' && !fcStart) fcStart = p.date;

      const hasCi = p.lower_95 !== null && p.upper_95 !== null;
      const lower = hasCi ? Math.max(0, p.lower_95 as number) : null;
      const upper = hasCi ? Math.max(lower ?? 0, p.upper_95 as number) : null;

      // Bridge forecast line from the last validation point for continuity
      const isFcBridge = idx === lastValIdx && p.predicted !== null;

      return {
        date: p.date,
        shortDate: shortAxisDate(p.date),
        phase: p.phase,
        actual: p.actual,
        valPredicted: p.phase === 'validation' ? p.predicted : null,
        fcPredicted: p.phase === 'forecast' || isFcBridge ? p.predicted : null,
        ciBase: lower,
        ciRange: lower !== null && upper !== null ? Number((upper - lower).toFixed(2)) : null,
        lower95: lower,
        upper95: upper,
      };
    });

    return {
      chartData: mapped,
      validationStartDate: valStart,
      forecastStartDate: fcStart,
    };
  }, [detail.series]);

  return (
    <div className="space-y-3">
      {/* Legend & interactive overlay toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-[#475569]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-[#475569]" />
            Historical actual
          </span>
          {showOverlay ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t-2 border-dashed border-[#2F8F7F]" />
              Validation predicted
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded-full bg-[#0C3B66]" />
            {detail.horizon}-day forecast ({detail.winning_model})
          </span>
          {showCiBand ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-sm bg-[#0C3B66]/15 border border-[#0C3B66]/30" />
              95% confidence interval
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowOverlay((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              showOverlay
                ? 'border-[#D4EEEA] bg-[#EDF7F5] text-[#237A6B]'
                : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            {showOverlay ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            Actual vs. predicted
          </button>
          <button
            type="button"
            onClick={() => setShowCiBand((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              showCiBand
                ? 'border-[#CFE0EE] bg-[#EEF4F9] text-[#0C3B66]'
                : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <Layers className="h-3 w-3" />
            95% CI band
          </button>
        </div>
      </div>

      {/* Main Composed Time-Series Chart */}
      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 14, right: 16, left: 0, bottom: 8 }}>
            <defs>
              <linearGradient id="pfCiRibbon" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0C3B66" stopOpacity={0.14} />
                <stop offset="100%" stopColor="#2F8F7F" stopOpacity={0.05} />
              </linearGradient>
            </defs>

            <CartesianGrid stroke={CHART_COLORS.grid} strokeDasharray="3 3" vertical={false} />

            <XAxis
              dataKey="date"
              tickFormatter={shortAxisDate}
              tick={{ fontSize: 11, fill: '#64748B' }}
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
              minTickGap={28}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748B' }}
              axisLine={false}
              tickLine={false}
              width={44}
              tickFormatter={(v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v)))}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0]?.payload as ChartDatum | undefined;
                if (!d) return null;
                const phaseBadge =
                  d.phase === 'forecast'
                    ? { label: 'Forecast horizon', variant: 'brand' as const }
                    : d.phase === 'validation'
                    ? { label: 'Validation window', variant: 'success' as const }
                    : { label: 'Historical actual', variant: 'default' as const };
                const activePred = d.phase === 'forecast' ? d.fcPredicted : d.valPredicted;
                const absErr =
                  d.actual !== null && activePred !== null ? Math.abs(d.actual - activePred) : null;

                return (
                  <div className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-pop text-xs min-w-[215px]">
                    <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#F1F5F9]">
                      <span className="font-semibold text-[#0F172A] tabular-nums">{fmtDate(d.date)}</span>
                      <Badge variant={phaseBadge.variant} className="text-[10px] py-0">
                        {phaseBadge.label}
                      </Badge>
                    </div>
                    <div className="space-y-1 tabular-nums">
                      {d.actual !== null ? (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#64748B]">Actual demand</span>
                          <span className="font-semibold text-[#0F172A]">{fmtNum1(d.actual)} units</span>
                        </div>
                      ) : null}
                      {activePred !== null ? (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#64748B]">
                            {d.phase === 'forecast' ? 'Forecasted demand' : 'Predicted demand'}
                          </span>
                          <span className="font-semibold text-[#0C3B66]">{fmtNum1(activePred)} units</span>
                        </div>
                      ) : null}
                      {absErr !== null ? (
                        <div className="flex items-center justify-between gap-4">
                          <span className="text-[#64748B]">Absolute error</span>
                          <span className="font-medium text-[#2F8F7F]">{fmtNum1(absErr)} units</span>
                        </div>
                      ) : null}
                      {d.lower95 !== null && d.upper95 !== null ? (
                        <div className="flex items-center justify-between gap-4 pt-1 border-t border-[#F1F5F9]">
                          <span className="text-[#64748B]">95% CI band</span>
                          <span className="font-medium text-[#475569]">
                            {fmtNum1(d.lower95)} – {fmtNum1(d.upper95)}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                );
              }}
            />

            {validationStartDate ? (
              <ReferenceLine
                x={validationStartDate}
                stroke="#94A3B8"
                strokeDasharray="4 4"
                label={{
                  value: 'Validation',
                  position: 'insideTopRight',
                  fill: '#64748B',
                  fontSize: 10,
                }}
              />
            ) : null}

            {forecastStartDate ? (
              <ReferenceLine
                x={forecastStartDate}
                stroke="#0C3B66"
                strokeWidth={1.25}
                strokeDasharray="4 3"
                label={{
                  value: `${detail.horizon}d Forecast`,
                  position: 'insideTopRight',
                  fill: '#0C3B66',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            ) : null}

            {/* Stacked Area for 95% Confidence Interval Band */}
            {showCiBand ? (
              <>
                <Area
                  type="monotone"
                  dataKey="ciBase"
                  stackId="ci"
                  stroke="none"
                  fill="transparent"
                  isAnimationActive={false}
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="ciRange"
                  stackId="ci"
                  stroke="#93B8D8"
                  strokeWidth={0.75}
                  strokeOpacity={0.65}
                  fill="url(#pfCiRibbon)"
                  isAnimationActive={false}
                  connectNulls={false}
                />
              </>
            ) : null}

            {/* Historical + Validation Actual line */}
            <Line
              type="monotone"
              dataKey="actual"
              name="Historical actual"
              stroke="#475569"
              strokeWidth={1.75}
              dot={false}
              activeDot={{ r: 4, fill: '#475569', stroke: '#FFFFFF', strokeWidth: 1.5 }}
              connectNulls={false}
              isAnimationActive={false}
            />

            {/* Validation Predicted Overlay */}
            {showOverlay ? (
              <Line
                type="monotone"
                dataKey="valPredicted"
                name="Validation predicted"
                stroke="#2F8F7F"
                strokeWidth={1.8}
                strokeDasharray="4 3"
                dot={false}
                activeDot={{ r: 4, fill: '#2F8F7F', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            ) : null}

            {/* Forward Forecast Line */}
            <Line
              type="monotone"
              dataKey="fcPredicted"
              name="Forecasted demand"
              stroke="#0C3B66"
              strokeWidth={2.25}
              dot={false}
              activeDot={{ r: 4.5, fill: '#0C3B66', stroke: '#FFFFFF', strokeWidth: 1.5 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
