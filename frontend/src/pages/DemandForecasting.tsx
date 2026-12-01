import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity,
  Award,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  Search,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartSkeleton,
  EmptyState,
  Input,
  KpiCard,
  KpiRowSkeleton,
  Select,
  SyntheticBanner,
  TableSkeleton,
  Tabs,
  type BadgeVariant,
} from '@/components/ui';
import { ForecastChart } from '@/components/forecasting/ForecastChart';
import { ModelComparisonCard } from '@/components/forecasting/ModelComparisonCard';
import { QuadrantRoutingGrid } from '@/components/forecasting/QuadrantRoutingGrid';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { cn, fmtNum, fmtNum1, fmtNum2 } from '@/lib/utils';
import {
  DEMAND_PROFILES,
  THERAPEUTIC_CLASSES,
  type ForecastDetailResponse,
  type ForecastHorizon,
  type ForecastSummary,
} from '@/types/pharmaflow';

function profileVariant(profile: string): BadgeVariant {
  const p = profile.toLowerCase();
  if (p.includes('smooth')) return 'success';
  if (p.includes('erratic')) return 'warning';
  if (p.includes('intermittent')) return 'info';
  if (p.includes('lumpy')) return 'critical';
  return 'default';
}

export default function DemandForecasting() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSkuParam = searchParams.get('sku');

  const { data: listData, loading: listLoading } = useApi(() => api.forecasts(), []);

  const [search, setSearch] = useState('');
  const [therapeuticClass, setTherapeuticClass] = useState('all');
  const [demandProfile, setDemandProfile] = useState('all');
  const [selectedSkuId, setSelectedSkuId] = useState<string>(initialSkuParam || '');
  const [horizon, setHorizon] = useState<ForecastHorizon>(60);

  // Sync default selected SKU once list arrives
  useEffect(() => {
    if (!listData?.items.length) return;
    if (selectedSkuId && listData.items.some((i) => i.sku_id === selectedSkuId)) return;
    setSelectedSkuId(listData.items[0].sku_id);
  }, [listData, selectedSkuId]);

  const filteredItems = useMemo(() => {
    const items = listData?.items ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (therapeuticClass !== 'all' && item.therapeutic_class !== therapeuticClass) {
        return false;
      }
      if (
        demandProfile !== 'all' &&
        !item.demand_profile.toLowerCase().includes(demandProfile.toLowerCase())
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.sku_id} ${item.product_name} ${item.therapeutic_class} ${item.winning_model}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [listData, search, therapeuticClass, demandProfile]);

  const activeSkuId = useMemo(() => {
    const items = listData?.items ?? [];
    if (!items.length) return null;
    if (selectedSkuId && items.some((i) => i.sku_id === selectedSkuId)) {
      return selectedSkuId;
    }
    return items[0].sku_id;
  }, [listData, selectedSkuId]);

  const [detail, setDetail] = useState<ForecastDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);

  useEffect(() => {
    if (!activeSkuId) return;
    let cancelled = false;
    setDetailLoading(true);
    api
      .forecastDetail(activeSkuId, horizon)
      .then((res) => {
        if (!cancelled) setDetail(res.data);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSkuId, horizon]);

  const handleSelectSku = (item: ForecastSummary) => {
    setSelectedSkuId(item.sku_id);
    setSearchParams({ sku: item.sku_id }, { replace: true });
  };

  const avgPortfolioRmsse = useMemo(() => {
    const items = listData?.items ?? [];
    if (!items.length) return 0;
    return items.reduce((sum, i) => sum + i.winning_rmsse, 0) / items.length;
  }, [listData]);

  return (
    <div className="space-y-5">
      {/* Page Title & Portfolio Benchmark Indicator */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-semibold text-[#0F172A] tracking-[-0.015em]">
              Demand Forecasting & SKU Explorer
            </h1>
            <Badge variant="brand">Module 2</Badge>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Syntetos–Boylan quadrant routing & multi-horizon statistical/ML benchmarks across 50 Somali EML formulations
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#475569] bg-white border border-[#E2E8F0] rounded-lg px-3 py-1.5 shadow-card tabular-nums">
          <TrendingUp className="h-3.5 w-3.5 text-[#2F8F7F]" />
          <span>Portfolio mean winning RMSSE:</span>
          <strong className="text-[#0C3B66]">{fmtNum2(avgPortfolioRmsse)}</strong>
        </div>
      </div>

      <SyntheticBanner
        dataOrigin={detail?.data_origin ?? listData?.data_origin}
        message="Empirically Calibrated Synthetic Benchmark Outputs · 50 Somali Essential Medicines List SKUs (2023–2025 Daily Replay, Seed 42) · Multi-Model Holdout Evaluation"
      />

      {/* Quadrant-to-Model Routing Summary Cards */}
      {listLoading && !listData ? (
        <KpiRowSkeleton count={4} />
      ) : listData ? (
        <QuadrantRoutingGrid
          quadrants={listData.quadrant_routing_summary}
          thresholds={listData.quadrant_thresholds}
          activeQuadrant={demandProfile}
          onSelectQuadrant={setDemandProfile}
        />
      ) : null}

      {/* Main Two-Column Explorer Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Searchable & Filterable Pharmaceutical SKU Table */}
        <Card className="xl:col-span-5 overflow-hidden">
          <CardHeader
            action={
              <Badge variant="outline" className="tabular-nums">
                {filteredItems.length} / {listData?.items.length ?? 50} SKUs
              </Badge>
            }
          >
            <CardTitle>Pharmaceutical SKU Directory</CardTitle>
            <CardDescription>Click any SKU to inspect its horizon forecast & model benchmarks</CardDescription>
          </CardHeader>

          {/* Search & Filters */}
          <div className="p-3.5 border-b border-[#F1F5F9] bg-[#F6F8FA]/80 space-y-2.5">
            <Input
              icon={<Search className="h-3.5 w-3.5" />}
              placeholder="Search SKU code, medicine, or winning model..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Select
                aria-label="Filter by therapeutic class"
                value={therapeuticClass}
                onChange={(e) => setTherapeuticClass(e.target.value)}
                options={[
                  { value: 'all', label: 'All 5 Therapeutic Classes' },
                  ...THERAPEUTIC_CLASSES.map((c) => ({ value: c, label: c })),
                ]}
              />
              <Select
                aria-label="Filter by Syntetos-Boylan demand profile"
                value={demandProfile}
                onChange={(e) => setDemandProfile(e.target.value)}
                options={[
                  { value: 'all', label: 'All Demand Profiles' },
                  ...DEMAND_PROFILES.map((p) => ({ value: p, label: `${p} Demand` })),
                ]}
              />
            </div>
          </div>

          {/* Scrollable SKU Table */}
          {listLoading && !listData ? (
            <div className="p-4">
              <TableSkeleton rows={8} />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No matching SKUs"
                description="Try adjusting your therapeutic class or Syntetos–Boylan demand profile filter."
              />
            </div>
          ) : (
            <div className="overflow-x-auto max-h-[680px] overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#F6F8FA] border-b border-[#E2E8F0] text-[11px] font-medium text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pl-4 pr-2">SKU / Medicine</th>
                    <th className="py-2.5 px-2">Profile</th>
                    <th className="py-2.5 px-2">Winner</th>
                    <th className="py-2.5 pl-2 pr-4 text-right">RMSSE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredItems.map((item) => {
                    const selected = item.sku_id === activeSkuId;
                    return (
                      <tr
                        key={item.sku_id}
                        onClick={() => handleSelectSku(item)}
                        className={cn(
                          'cursor-pointer transition-colors',
                          selected
                            ? 'bg-[#EEF4F9] hover:bg-[#EEF4F9]'
                            : 'hover:bg-[#F6F8FA]',
                        )}
                      >
                        <td
                          className={cn(
                            'py-2.5 pl-4 pr-2 border-l-[3px]',
                            selected ? 'border-l-[#0C3B66]' : 'border-l-transparent',
                          )}
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[#0C3B66]">
                              {item.sku_id}
                            </span>
                            <span className="text-[10px] text-[#94A3B8] truncate max-w-[115px]">
                              · {item.therapeutic_class}
                            </span>
                          </div>
                          <div className="font-medium text-[#0F172A] leading-snug mt-0.5 line-clamp-1">
                            {item.product_name}
                          </div>
                          <div className="text-[10px] text-[#64748B] tabular-nums mt-0.5">
                            d̄ {fmtNum1(item.avg_daily_demand)}/day · 60d est. {fmtNum(item.forecast_60d_total)}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 align-middle">
                          <Badge variant={profileVariant(item.demand_profile)} className="text-[10px]">
                            {item.demand_profile}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-2 align-middle">
                          <span className="inline-flex items-center rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#1E293B] whitespace-nowrap">
                            {item.winning_model}
                          </span>
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right align-middle tabular-nums">
                          <span
                            className={cn(
                              'font-semibold',
                              item.winning_rmsse < 0.85
                                ? 'text-[#1F7A63]'
                                : item.winning_rmsse < 1.0
                                ? 'text-[#0F172A]'
                                : 'text-[#B45309]',
                            )}
                          >
                            {fmtNum2(item.winning_rmsse)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Right: Interactive Forecasting Workspace for Selected SKU */}
        <div className="xl:col-span-7 space-y-4">
          {detailLoading && !detail ? (
            <>
              <KpiRowSkeleton count={4} />
              <ChartSkeleton height="h-[340px]" />
              <TableSkeleton rows={6} />
            </>
          ) : detail ? (
            <>
              {/* Selected SKU Header + Horizon Toggle */}
              <Card>
                <CardContent className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#0C3B66] text-white">
                          {detail.sku_id}
                        </span>
                        <Badge variant={profileVariant(detail.demand_profile)} dot>
                          {detail.demand_profile} Profile
                        </Badge>
                        <Badge variant="outline">{detail.therapeutic_class}</Badge>
                      </div>
                      <h2 className="text-[16px] font-semibold text-[#0F172A] mt-2 leading-snug">
                        {detail.product_name}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] tabular-nums">
                        <span>
                          ADI: <strong className="text-[#0F172A]">{fmtNum2(detail.adi)}</strong>
                        </span>
                        <span>
                          CV²: <strong className="text-[#0F172A]">{fmtNum2(detail.cv2)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#0C3B66] font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#2F8F7F]" />
                          Routed to {detail.winning_model}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span className="text-[11px] font-medium text-[#64748B]">
                        Forecast horizon
                      </span>
                      <Tabs<string>
                        value={String(horizon)}
                        onChange={(v) => setHorizon(Number(v) as ForecastHorizon)}
                        items={[
                          { value: '45', label: '45-Day' },
                          { value: '60', label: '60-Day' },
                          { value: '90', label: '90-Day' },
                        ]}
                      />
                    </div>
                  </div>

                  {/* Concise Quadrant Routing Rationale Strip */}
                  <div className="mt-3.5 rounded-lg border border-[#D4EEEA] bg-[#EDF7F5]/75 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[#0F172A]">
                    <Sparkles className="h-4 w-4 text-[#2F8F7F] shrink-0 mt-0.5" />
                    <div className="leading-relaxed">
                      <span className="font-semibold text-[#0C3B66]">Winning model selection ({detail.winning_model}): </span>
                      <span className="text-[#1E293B]">{detail.winning_rationale}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Forecast Accuracy & Key Results KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <KpiCard
                  label="Winning Model"
                  value={detail.winning_model}
                  subtitle={`${detail.demand_profile} quadrant winner`}
                  icon={<Award className="h-4 w-4" />}
                  tone="brand"
                />
                <KpiCard
                  label="Holdout RMSSE"
                  value={fmtNum2(detail.metrics_summary.rmsse)}
                  delta={detail.metrics_summary.rmsse < 1 ? 'Beats Naive' : 'Near Naive'}
                  deltaType={detail.metrics_summary.rmsse < 1 ? 'positive' : 'neutral'}
                  subtitle="Root Mean Squared Scaled Error"
                  icon={<Activity className="h-4 w-4" />}
                  tone={detail.metrics_summary.rmsse < 1 ? 'teal' : 'warning'}
                />
                <KpiCard
                  label="MAE / MASE"
                  value={fmtNum2(detail.metrics_summary.mae)}
                  delta={`MASE ${fmtNum2(detail.metrics_summary.mase)}`}
                  deltaType="neutral"
                  subtitle="Mean Abs. Error (units/day)"
                  icon={<BarChart3 className="h-4 w-4" />}
                  tone="neutral"
                />
                <KpiCard
                  label={`${detail.horizon}-Day Forecast`}
                  value={fmtNum(detail.metrics_summary.horizon_total_forecast)}
                  subtitle={`Avg ${fmtNum1(detail.metrics_summary.avg_daily_forecast)} units/day`}
                  icon={<CalendarRange className="h-4 w-4" />}
                  tone="teal"
                />
              </div>

              {/* Statistical Demand Forecast Time-Series Chart */}
              <Card>
                <CardHeader
                  action={
                    <Badge variant="outline" className="tabular-nums">
                      {detail.horizon}-Day Corridor Horizon
                    </Badge>
                  }
                >
                  <CardTitle>
                    {detail.horizon}-Day Demand Forecast & Actual vs. Predicted Overlay
                  </CardTitle>
                  <CardDescription>
                    Historical daily demand, validation holdout fit, forward trajectory, and 95% prediction interval ribbon
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ForecastChart detail={detail} />
                </CardContent>
              </Card>

              {/* Model Comparison Table */}
              <ModelComparisonCard detail={detail} />
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
