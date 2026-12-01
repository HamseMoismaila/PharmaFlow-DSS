import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  DollarSign,
  FlaskConical,
  Play,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import {
  CHART_COLORS,
  cn,
  fmtNum,
  fmtNum1,
  fmtUSD,
  fmtUSDCompact,
} from '@/lib/utils';
import type {
  MetricCI,
  PolicyResult,
  ScenarioKey,
  SimulationResult,
  SimulationScenario,
} from '@/types/pharmaflow';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartSkeleton,
  EmptyState,
  KpiCard,
  KpiRowSkeleton,
  SyntheticBanner,
  TableSkeleton,
  useToast,
} from '@/components/ui';

const FALLBACK_SCENARIOS: SimulationScenario[] = [
  {
    id: 'baseline',
    name: 'Baseline Corridor',
    description: 'Standard Berbera–Hargeisa maritime & customs lead time under normal seasonal demand.',
    lead_time_min: 45,
    lead_time_max: 90,
    surge_multiplier: 1.0,
    surge_classes: [],
    surge_days: null,
  },
  {
    id: 'port_delay',
    name: 'Port-Delay Shock',
    description: 'Severe Red Sea / Berbera port congestion extending replenishment lead times to 90–120 days.',
    lead_time_min: 90,
    lead_time_max: 120,
    surge_multiplier: 1.0,
    surge_classes: [],
    surge_days: null,
  },
  {
    id: 'epidemic_surge',
    name: 'Epidemic Demand Surge',
    description: 'Acute 3.0× demand spike across Antibacterials & Gastrointestinal SKUs during Days 852–911.',
    lead_time_min: 45,
    lead_time_max: 90,
    surge_multiplier: 3.0,
    surge_classes: ['Antibacterials', 'Gastrointestinal'],
    surge_days: 'Days 852–911',
  },
  {
    id: 'compound_disaster',
    name: 'Compound Disaster',
    description: 'Simultaneous Port-Delay Shock (90–120d) and 3.0× Epidemic Demand Surge (Days 852–911).',
    lead_time_min: 90,
    lead_time_max: 120,
    surge_multiplier: 3.0,
    surge_classes: ['Antibacterials', 'Gastrointestinal'],
    surge_days: 'Days 852–911',
  },
];

function formatCI(ci: MetricCI, mode: 'pct' | 'days' | 'usd') {
  if (mode === 'pct') {
    return `${fmtNum1(ci.mean)}% ± ${fmtNum1(ci.ci_half)}%`;
  }
  if (mode === 'days') {
    return `${fmtNum1(ci.mean)} ± ${fmtNum1(ci.ci_half)}`;
  }
  return `${fmtUSD(ci.mean)} ± ${fmtUSD(ci.ci_half)}`;
}

function formatCIRange(ci: MetricCI, mode: 'pct' | 'days' | 'usd') {
  if (mode === 'pct') {
    return `[${fmtNum1(ci.ci_low)}%, ${fmtNum1(ci.ci_high)}%]`;
  }
  if (mode === 'days') {
    return `[${fmtNum1(ci.ci_low)}, ${fmtNum1(ci.ci_high)} d]`;
  }
  return `[${fmtUSDCompact(ci.ci_low)}, ${fmtUSDCompact(ci.ci_high)}]`;
}

function isPharmaFlowPolicy(p: PolicyResult) {
  const id = p.policy_id.toLowerCase();
  const name = p.policy_name.toLowerCase();
  return id.includes('pharmaflow') || name.includes('pharmaflow');
}

export default function SimulationStudio() {
  const { data: scenariosMeta } = useApi(() => api.simulationScenarios(), []);
  const { toast } = useToast();

  const [selectedScenario, setSelectedScenario] = useState<ScenarioKey>('baseline');
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scenarios = scenariosMeta?.scenarios?.length ? scenariosMeta.scenarios : FALLBACK_SCENARIOS;
  const activeScenarioObj = scenarios.find((s) => s.id === selectedScenario) ?? scenarios[0];

  const executeSimulation = useCallback(
    async (scenario: ScenarioKey, notify = false) => {
      setRunning(true);
      setError(null);
      try {
        const res = await api.runSimulation({
          scenario,
          replications: scenariosMeta?.default_replications ?? 30,
        });
        setResult(res.data);
        if (notify) {
          const scName = scenarios.find((s) => s.id === scenario)?.name ?? scenario;
          toast({
            title: `Simulation complete: ${scName}`,
            description: `N = ${scenariosMeta?.default_replications ?? 30} CRN replications finished in ${fmtNum(res.data.runtime_ms)} ms${res.data.cached ? ' (cached)' : ''}.`,
            tone: 'success',
          });
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Simulation request failed';
        setError(msg);
        toast({
          title: 'Simulation failed',
          description: msg,
          tone: 'error',
        });
      } finally {
        setRunning(false);
      }
    },
    [scenarios, scenariosMeta?.default_replications, toast],
  );

  // Run baseline on initial mount so the studio renders populated immediately
  useEffect(() => {
    void executeSimulation('baseline', false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectScenario = (id: ScenarioKey) => {
    setSelectedScenario(id);
    void executeSimulation(id, false);
  };

  const policies = result?.policies ?? [];
  const pharmaFlowPolicy = policies.find(isPharmaFlowPolicy) ?? policies[0];
  const deltas = result?.deltas_vs_static;

  const costBreakdownChartData = policies.map((p) => ({
    name: p.short_name || p.policy_name,
    fullName: p.policy_name,
    holding: Math.round(p.cost_breakdown.holding_usd),
    ordering: Math.round(p.cost_breakdown.ordering_usd),
    shortage: Math.round(p.cost_breakdown.shortage_usd),
    expiry: Math.round(p.cost_breakdown.expiry_writeoff_usd),
    total: Math.round(p.total_cost_usd.mean),
  }));

  const serviceVsCostChartData = policies.map((p) => ({
    name: p.short_name || p.policy_name,
    fullName: p.policy_name,
    csl: Number(p.csl_pct.mean.toFixed(1)),
    fillRate: Number(p.fill_rate_pct.mean.toFixed(1)),
    totalCost: Math.round(p.total_cost_usd.mean),
  }));

  return (
    <div className="space-y-5">
      {/* Prominent Simulation Disclosure Banner */}
      <SyntheticBanner
        mode="simulation"
        message={
          result?.disclaimer ||
          'All policy metrics below are controlled Monte Carlo discrete-event simulation outputs (N = 30 Common Random Numbers replications with 95% Student’s t confidence intervals over the 365-day FY 2025 replay window) — strictly distinct from actual historical wholesale financial performance.'
        }
      />

      {/* Scenario Configuration Controls */}
      <Card>
        <CardHeader
          action={
            <div className="flex items-center gap-2.5">
              {result && (
                <Badge variant="outline" className="hidden sm:inline-flex tabular-nums">
                  {fmtNum(result.runtime_ms)} ms {result.cached ? '· Cached' : '· Live Run'}
                </Badge>
              )}
              <Button
                variant="primary"
                size="md"
                loading={running}
                icon={<Play className="h-3.5 w-3.5" />}
                onClick={() => void executeSimulation(selectedScenario, true)}
              >
                {running ? 'Running N=30 CRN...' : 'Run Simulation'}
              </Button>
            </div>
          }
        >
          <CardTitle>Stress-Test Scenario Configuration</CardTitle>
          <CardDescription>
            Compare 4 replenishment policies under identical Common Random Numbers (CRN) demand & lead-time trajectories
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {scenarios.map((sc) => {
              const active = sc.id === selectedScenario;
              const isShock = sc.id !== 'baseline';
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleSelectScenario(sc.id)}
                  className={cn(
                    'text-left rounded-lg border p-3.5 transition-all focus:outline-none focus:ring-2 focus:ring-[#0C3B66]/20',
                    active
                      ? 'border-[#0C3B66] bg-[#EEF4F9]/75 shadow-sm'
                      : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#F6F8FA]',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {sc.id === 'baseline' ? (
                        <CheckCircle2 className={cn('h-4 w-4 shrink-0', active ? 'text-[#2F8F7F]' : 'text-[#64748B]')} />
                      ) : sc.id === 'port_delay' ? (
                        <Clock className={cn('h-4 w-4 shrink-0', active ? 'text-[#D97706]' : 'text-[#64748B]')} />
                      ) : sc.id === 'epidemic_surge' ? (
                        <Zap className={cn('h-4 w-4 shrink-0', active ? 'text-[#DC2626]' : 'text-[#64748B]')} />
                      ) : (
                        <ShieldAlert className={cn('h-4 w-4 shrink-0', active ? 'text-[#DC2626]' : 'text-[#64748B]')} />
                      )}
                      <span className={cn('text-xs font-semibold', active ? 'text-[#0C3B66]' : 'text-[#0F172A]')}>
                        {sc.name}
                      </span>
                    </div>
                    {active && <Badge variant="brand">Selected</Badge>}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#64748B] leading-snug line-clamp-2">
                    {sc.description}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[#475569] border border-[#E2E8F0]">
                      L ~ U({sc.lead_time_min}, {sc.lead_time_max})d
                    </span>
                    {sc.surge_multiplier > 1 ? (
                      <span className="rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[#B91C1C] border border-[#FECACA]">
                        {sc.surge_multiplier.toFixed(1)}× Surge
                      </span>
                    ) : isShock ? null : (
                      <span className="rounded bg-[#EDF7F5] px-1.5 py-0.5 text-[#1F7A63] border border-[#CBE9E2]">
                        Normal Demand
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Main Results Area */}
      {running && !result ? (
        <div className="space-y-5">
          <KpiRowSkeleton count={4} />
          <TableSkeleton rows={4} cols={6} />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <ChartSkeleton height={300} />
            <ChartSkeleton height={300} />
          </div>
        </div>
      ) : error && !result ? (
        <Card>
          <CardContent>
            <EmptyState
              icon={<AlertTriangle className="h-5 w-5" />}
              title="Simulation execution failed"
              description={error}
              action={
                <Button variant="primary" onClick={() => void executeSimulation(selectedScenario, true)}>
                  Retry Simulation
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : result ? (
        <>
          {/* KPI Delta Cards vs Static 90-Day Buffer */}
          {deltas && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <KpiCard
                label="Total Cost Savings vs Static 90d"
                value={fmtUSD(deltas.total_cost_savings_usd)}
                delta={`${deltas.total_cost_savings_pct >= 0 ? '-' : '+'}${fmtNum1(Math.abs(deltas.total_cost_savings_pct))}%`}
                deltaType={deltas.total_cost_savings_usd >= 0 ? 'positive' : 'negative'}
                subtitle={
                  pharmaFlowPolicy
                    ? `PharmaFlow Total: ${fmtUSD(pharmaFlowPolicy.total_cost_usd.mean)}`
                    : 'Proposed Dynamic vs Importer 1'
                }
                icon={<DollarSign className="h-4 w-4" />}
                tone="brand"
              />
              <KpiCard
                label="Expiry Write-off Reduction"
                value={fmtUSD(deltas.expiry_reduction_usd)}
                delta={`${deltas.expiry_reduction_pct >= 0 ? '-' : '+'}${fmtNum1(Math.abs(deltas.expiry_reduction_pct))}%`}
                deltaType={deltas.expiry_reduction_usd >= 0 ? 'positive' : 'negative'}
                subtitle={
                  pharmaFlowPolicy
                    ? `PharmaFlow Write-offs: ${fmtUSD(pharmaFlowPolicy.expiry_writeoff_usd.mean)}`
                    : 'Driven by FEFO RSL order cap'
                }
                icon={<TrendingDown className="h-4 w-4" />}
                tone="teal"
              />
              <KpiCard
                label="Cycle Service Level (CSL) Gain"
                value={`${deltas.csl_gain_pts >= 0 ? '+' : ''}${fmtNum1(deltas.csl_gain_pts)} pts`}
                delta={pharmaFlowPolicy ? `${fmtNum1(pharmaFlowPolicy.csl_pct.mean)}% CSL` : undefined}
                deltaType={deltas.csl_gain_pts >= 0 ? 'positive' : 'negative'}
                subtitle={
                  pharmaFlowPolicy
                    ? `95% CI: ${formatCIRange(pharmaFlowPolicy.csl_pct, 'pct')}`
                    : 'Across 50 Somali EML SKUs'
                }
                icon={<Award className="h-4 w-4" />}
                tone="brand"
              />
              <KpiCard
                label="Stockout Days Reduction"
                value={`${deltas.stockout_days_reduction_pct >= 0 ? '-' : '+'}${fmtNum1(Math.abs(deltas.stockout_days_reduction_pct))}%`}
                delta={`${deltas.fill_rate_gain_pts >= 0 ? '+' : ''}${fmtNum1(deltas.fill_rate_gain_pts)} pts Fill`}
                deltaType={deltas.stockout_days_reduction_pct >= 0 ? 'positive' : 'negative'}
                subtitle={
                  pharmaFlowPolicy
                    ? `PharmaFlow Stockouts: ${fmtNum1(pharmaFlowPolicy.stockout_days.mean)} days/yr`
                    : 'vs Static 90-Day Buffer'
                }
                icon={<Activity className="h-4 w-4" />}
                tone="teal"
              />
            </div>
          )}

          {/* 4-Policy Comparison Table */}
          <Card>
            <CardHeader
              action={
                <Badge variant="brand" dot>
                  Scenario: {activeScenarioObj?.name ?? result.scenario}
                </Badge>
              }
            >
              <CardTitle>4-Policy Comparative Performance (Mean ± 95% CI)</CardTitle>
              <CardDescription>
                Paired Common Random Numbers evaluation across all 50 SKUs — lower cost, stockout days, and write-offs are better
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B]">
                    <th className="px-5 py-2.5">Replenishment policy</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Cycle service level (%)</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Order fill rate (%)</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Stockout days</th>
                    <th className="px-4 py-2.5 text-right whitespace-nowrap">Expiry write-offs (USD)</th>
                    <th className="px-5 py-2.5 text-right whitespace-nowrap">Total inventory cost (USD)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-xs">
                  {policies.map((p) => {
                    const proposed = isPharmaFlowPolicy(p);
                    return (
                      <tr
                        key={p.policy_id}
                        className={cn(
                          'transition-colors',
                          proposed ? 'bg-[#EEF4F9]/60 hover:bg-[#EEF4F9]' : 'hover:bg-[#F6F8FA]',
                        )}
                      >
                        <td className="px-5 py-3.5 min-w-[240px]">
                          <div className="flex items-center gap-2">
                            <span className={cn('font-semibold', proposed ? 'text-[#0C3B66]' : 'text-[#0F172A]')}>
                              {p.policy_name}
                            </span>
                            {proposed && (
                              <Badge variant="brand" className="text-[10px]">
                                <Sparkles className="h-2.5 w-2.5" /> Proposed
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug max-w-md">
                            {p.description}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div className={cn('font-semibold', proposed ? 'text-[#1F7A63]' : 'text-[#0F172A]')}>
                            {formatCI(p.csl_pct, 'pct')}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-0.5">
                            {formatCIRange(p.csl_pct, 'pct')}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div className={cn('font-semibold', proposed ? 'text-[#1F7A63]' : 'text-[#0F172A]')}>
                            {formatCI(p.fill_rate_pct, 'pct')}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-0.5">
                            {formatCIRange(p.fill_rate_pct, 'pct')}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div
                            className={cn(
                              'font-semibold',
                              p.stockout_days.mean > 40
                                ? 'text-[#B91C1C]'
                                : p.stockout_days.mean > 15
                                  ? 'text-[#B45309]'
                                  : 'text-[#1F7A63]',
                            )}
                          >
                            {formatCI(p.stockout_days, 'days')}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-0.5">
                            {formatCIRange(p.stockout_days, 'days')}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div
                            className={cn(
                              'font-semibold',
                              proposed ? 'text-[#1F7A63]' : 'text-[#B91C1C]',
                            )}
                          >
                            {formatCI(p.expiry_writeoff_usd, 'usd')}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-0.5">
                            {formatCIRange(p.expiry_writeoff_usd, 'usd')}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap tabular-nums">
                          <div className={cn('text-sm font-semibold', proposed ? 'text-[#0C3B66]' : 'text-[#0F172A]')}>
                            {formatCI(p.total_cost_usd, 'usd')}
                          </div>
                          <div className="text-[10px] text-[#64748B] mt-0.5">
                            {formatCIRange(p.total_cost_usd, 'usd')}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Interactive Recharts Comparisons */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chart 1: Stacked Cost Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Total Inventory Cost Breakdown by Policy</CardTitle>
                <CardDescription>
                  Stacked mean annual cost components (Holding, Ordering, Shortage, Expiry Write-offs)
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={costBreakdownChartData}
                      margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11 }}
                        axisLine={{ stroke: CHART_COLORS.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => fmtUSDCompact(v)}
                      />
                      <Tooltip
                        cursor={{ fill: '#F8FAFC' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload as (typeof costBreakdownChartData)[number];
                          return (
                            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-pop text-xs tabular-nums">
                              <p className="font-semibold text-[#0F172A] pb-1.5 mb-1.5 border-b border-[#F1F5F9]">
                                {row.fullName}
                              </p>
                              <div className="space-y-1">
                                <div className="flex justify-between gap-5">
                                  <span className="text-[#64748B]">Holding Cost</span>
                                  <span className="font-medium text-[#0C3B66]">{fmtUSD(row.holding)}</span>
                                </div>
                                <div className="flex justify-between gap-5">
                                  <span className="text-[#64748B]">Ordering Cost</span>
                                  <span className="font-medium text-[#2F8F7F]">{fmtUSD(row.ordering)}</span>
                                </div>
                                <div className="flex justify-between gap-5">
                                  <span className="text-[#64748B]">Shortage Penalty</span>
                                  <span className="font-medium text-[#B45309]">{fmtUSD(row.shortage)}</span>
                                </div>
                                <div className="flex justify-between gap-5">
                                  <span className="text-[#64748B]">Expiry Write-offs</span>
                                  <span className="font-medium text-[#B91C1C]">{fmtUSD(row.expiry)}</span>
                                </div>
                                <div className="flex justify-between gap-5 pt-1 mt-1 border-t border-[#F1F5F9] font-semibold text-[#0F172A]">
                                  <span>Total Annual Cost</span>
                                  <span>{fmtUSD(row.total)}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                      <Bar dataKey="holding" name="Holding" stackId="cost" fill="#0C3B66" maxBarSize={48} />
                      <Bar dataKey="ordering" name="Ordering" stackId="cost" fill="#2F8F7F" maxBarSize={48} />
                      <Bar dataKey="shortage" name="Shortage" stackId="cost" fill="#D97706" maxBarSize={48} />
                      <Bar
                        dataKey="expiry"
                        name="Expiry Write-offs"
                        stackId="cost"
                        fill="#DC2626"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={48}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Chart 2: Service Level vs Total Inventory Cost */}
            <Card>
              <CardHeader>
                <CardTitle>Service Level vs Total Inventory Cost</CardTitle>
                <CardDescription>
                  Cycle Service Level & Order Fill Rate (left %) against Total Cost (right USD)
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={serviceVsCostChartData}
                      margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#475569', fontSize: 11 }}
                        axisLine={{ stroke: CHART_COLORS.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="left"
                        domain={[0, 100]}
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `${v}%`}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={{ fill: '#64748B', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => fmtUSDCompact(v)}
                      />
                      <Tooltip
                        cursor={{ fill: '#F8FAFC' }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const row = payload[0].payload as (typeof serviceVsCostChartData)[number];
                          return (
                            <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-pop text-xs tabular-nums">
                              <p className="font-semibold text-[#0F172A] pb-1.5 mb-1.5 border-b border-[#F1F5F9]">
                                {row.fullName}
                              </p>
                              <div className="space-y-1">
                                <div className="flex justify-between gap-5">
                                  <span className="text-[#64748B]">Cycle Service Level</span>
                                  <span className="font-semibold text-[#0C3B66]">{fmtNum1(row.csl)}%</span>
                                </div>
                                <div className="flex justify-between gap-5">
                                  <span className="text-[#64748B]">Order Fill Rate</span>
                                  <span className="font-semibold text-[#2F8F7F]">{fmtNum1(row.fillRate)}%</span>
                                </div>
                                <div className="flex justify-between gap-5 pt-1 mt-1 border-t border-[#F1F5F9]">
                                  <span className="text-[#64748B]">Total Inventory Cost</span>
                                  <span className="font-semibold text-[#0F172A]">{fmtUSD(row.totalCost)}</span>
                                </div>
                              </div>
                            </div>
                          );
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                      <Bar
                        yAxisId="left"
                        dataKey="csl"
                        name="Cycle Service Level (%)"
                        fill="#0C3B66"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                      />
                      <Bar
                        yAxisId="left"
                        dataKey="fillRate"
                        name="Order Fill Rate (%)"
                        fill="#6CB8AB"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={26}
                      />
                      <Line
                        yAxisId="right"
                        type="monotone"
                        dataKey="totalCost"
                        name="Total Cost (USD)"
                        stroke="#D97706"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 2 }}
                        activeDot={{ r: 6 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Replication Metadata Panel */}
          <Card>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-full bg-[#EEF4F9] border border-[#DCE9F4] flex items-center justify-center text-[#0C3B66]">
                    <FlaskConical className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-[#0F172A]">
                      Experimental Design & Replication Metadata
                    </div>
                    <div className="text-[11px] text-[#64748B]">
                      Controlled discrete-event verification with paired variance reduction
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  <span className="rounded-md border border-[#E2E8F0] bg-[#F6F8FA] px-2.5 py-1 text-[#1E293B]">
                    N = {scenariosMeta?.default_replications ?? 30} Replications
                  </span>
                  <span className="rounded-md border border-[#E2E8F0] bg-[#F6F8FA] px-2.5 py-1 text-[#1E293B]">
                    SeedSequence({scenariosMeta?.seed ?? 42})
                  </span>
                  <span className="rounded-md border border-[#E2E8F0] bg-[#F6F8FA] px-2.5 py-1 text-[#1E293B]">
                    Common Random Numbers (CRN)
                  </span>
                  <span className="rounded-md border border-[#E2E8F0] bg-[#F6F8FA] px-2.5 py-1 text-[#1E293B]">
                    {scenariosMeta?.replay_window ?? '365-day FY 2025 Replay Window'}
                  </span>
                  <span className="rounded-md border border-[#CBE9E2] bg-[#EDF7F5] px-2.5 py-1 text-[#1F7A63]">
                    95% Student’s t-CI (df = {(scenariosMeta?.default_replications ?? 30) - 1})
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
