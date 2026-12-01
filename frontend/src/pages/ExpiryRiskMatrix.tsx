import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Clock,
  DollarSign,
  Download,
  Layers,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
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
  downloadText,
  fmtDate,
  fmtNum,
  fmtPct,
  fmtUSD,
  fmtUSD2,
  fmtUSDCompact,
  toCSV,
} from '@/lib/utils';
import {
  THERAPEUTIC_CLASSES,
  type ExpiryLot,
  type RiskLevel,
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
  Input,
  KpiCard,
  KpiRowSkeleton,
  Select,
  SyntheticBanner,
  TableSkeleton,
  Tabs,
  statusVariant,
  useToast,
} from '@/components/ui';

type SortKey =
  | 'fefo_priority'
  | 'product_name'
  | 'lot_id'
  | 'available_qty'
  | 'expiration_date'
  | 'remaining_shelf_life_days'
  | 'likely_to_expire_qty'
  | 'financial_exposure_usd'
  | 'risk_level';

const RISK_ORDER: Record<RiskLevel, number> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

const BUCKET_COLORS: Record<string, string> = {
  '0-30d': '#DC2626',
  '31-60d': '#D97706',
  '61-90d': '#EAB308',
  '91-180d': '#2F8F7F',
  '180d+': '#0C3B66',
};

const CLASS_DONUT_COLORS = ['#0C3B66', '#2F8F7F', '#3B6E9C', '#D97706', '#64748B'];

export default function ExpiryRiskMatrix() {
  const { data, loading, error, reload } = useApi(() => api.expiry(), []);
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [riskFilter, setRiskFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [timelineMetric, setTimelineMetric] = useState<'value' | 'units'>('value');
  const [sortKey, setSortKey] = useState<SortKey>('fefo_priority');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'financial_exposure_usd' || key === 'likely_to_expire_qty' ? 'desc' : 'asc');
    }
  };

  const filteredLots = useMemo(() => {
    const lots = data?.lots ?? [];
    const q = search.trim().toLowerCase();

    const filtered = lots.filter((lot) => {
      if (riskFilter !== 'all' && lot.risk_level !== riskFilter) return false;
      if (classFilter !== 'all' && lot.therapeutic_class !== classFilter) return false;
      if (q) {
        const hay = `${lot.product_name} ${lot.sku_id} ${lot.lot_id} ${lot.therapeutic_class}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const dir = sortDir === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortKey) {
        case 'fefo_priority':
          return (a.fefo_priority - b.fefo_priority) * dir;
        case 'product_name':
          return a.product_name.localeCompare(b.product_name) * dir;
        case 'lot_id':
          return a.lot_id.localeCompare(b.lot_id) * dir;
        case 'available_qty':
          return (a.available_qty - b.available_qty) * dir;
        case 'expiration_date':
          return a.expiration_date.localeCompare(b.expiration_date) * dir;
        case 'remaining_shelf_life_days':
          return (a.remaining_shelf_life_days - b.remaining_shelf_life_days) * dir;
        case 'likely_to_expire_qty':
          return (a.likely_to_expire_qty - b.likely_to_expire_qty) * dir;
        case 'financial_exposure_usd':
          return (a.financial_exposure_usd - b.financial_exposure_usd) * dir;
        case 'risk_level':
          return (RISK_ORDER[a.risk_level] - RISK_ORDER[b.risk_level]) * dir;
        default:
          return 0;
      }
    });
  }, [data?.lots, search, riskFilter, classFilter, sortKey, sortDir]);

  const handleExportCSV = () => {
    if (!filteredLots.length) return;
    const rows = filteredLots.map((l) => ({
      fefo_priority: l.fefo_priority,
      sku_id: l.sku_id,
      product_name: l.product_name,
      therapeutic_class: l.therapeutic_class,
      lot_id: l.lot_id,
      available_qty: l.available_qty,
      expiration_date: l.expiration_date,
      remaining_shelf_life_days: l.remaining_shelf_life_days,
      projected_sell_through_qty: l.projected_sell_through_qty,
      likely_to_expire_qty: l.likely_to_expire_qty,
      financial_exposure_usd: l.financial_exposure_usd,
      risk_level: l.risk_level,
      recommended_action: l.recommended_action,
    }));
    downloadText('pharmaflow-expiry-risk-matrix.csv', toCSV(rows));
    toast({
      title: 'Expiry risk table exported',
      description: `Downloaded ${filteredLots.length} batch records as CSV.`,
      tone: 'success',
    });
  };

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <KpiRowSkeleton count={4} />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7">
            <ChartSkeleton height={290} />
          </div>
          <div className="lg:col-span-5">
            <ChartSkeleton height={290} />
          </div>
        </div>
        <TableSkeleton rows={8} cols={8} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card>
        <CardContent>
          <EmptyState
            icon={<AlertTriangle className="h-5 w-5" />}
            title="Unable to load Batch Expiry Risk Matrix"
            description={error ?? 'The expiry analytics payload could not be retrieved.'}
            action={<Button onClick={() => void reload()}>Retry</Button>}
          />
        </CardContent>
      </Card>
    );
  }

  const { summary, timeline_buckets, exposure_by_class, fefo_explanation } = data;
  const criticalHighCount = summary.critical_batches + summary.high_batches;
  const totalClassExposure = exposure_by_class.reduce((acc, c) => acc + c.exposure_usd, 0);

  return (
    <div className="space-y-5">
      <SyntheticBanner dataOrigin={data.data_origin} />

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          label="Total Batches Tracked"
          value={fmtNum(summary.total_batches)}
          subtitle={`${summary.low_batches} Low · ${summary.medium_batches} Medium risk lots`}
          icon={<Layers className="h-4 w-4" />}
          tone="brand"
        />
        <KpiCard
          label="Critical / High Risk Batches"
          value={fmtNum(criticalHighCount)}
          delta={`${summary.critical_batches} Critical`}
          deltaType={summary.critical_batches > 0 ? 'negative' : 'positive'}
          subtitle={`${summary.high_batches} High risk · Immediate FEFO dispatch`}
          icon={<AlertTriangle className="h-4 w-4" />}
          tone="critical"
          onClick={() => setRiskFilter(riskFilter === 'Critical' ? 'all' : 'Critical')}
        />
        <KpiCard
          label="Total Financial Exposure at Risk"
          value={fmtUSD(summary.total_exposure_usd)}
          delta={`${fmtNum(summary.likely_to_expire_units)} units`}
          deltaType="negative"
          subtitle={`${fmtUSD(summary.critical_high_exposure_usd)} in Critical & High lots`}
          icon={<DollarSign className="h-4 w-4" />}
          tone="warning"
        />
        <KpiCard
          label="Potential Preventable Write-off"
          value={fmtUSD(summary.preventable_writeoff_usd)}
          delta={`${fefo_explanation.skus_capped_count} SKUs capped`}
          deltaType="positive"
          subtitle={`Est. ${fmtUSDCompact(fefo_explanation.projected_annual_savings_usd)}/yr saved via FEFO cap`}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="teal"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Chart 1: Expiry Timeline */}
        <Card className="lg:col-span-7">
          <CardHeader
            action={
              <Tabs
                value={timelineMetric}
                onChange={setTimelineMetric}
                items={[
                  { value: 'value', label: 'Value (USD)' },
                  { value: 'units', label: 'Units' },
                ]}
              />
            }
          >
            <CardTitle>Expiry Horizon Timeline</CardTitle>
            <CardDescription>
              Batch inventory & projected write-off exposure across remaining shelf-life windows
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-[275px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={timeline_buckets}
                  margin={{ top: 8, right: 12, left: 4, bottom: 4 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_COLORS.grid} vertical={false} />
                  <XAxis
                    dataKey="bucket"
                    tick={{ fill: '#475569', fontSize: 11 }}
                    axisLine={{ stroke: CHART_COLORS.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v: number) =>
                      timelineMetric === 'value' ? fmtUSDCompact(v) : fmtNum(v)
                    }
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC' }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload?.length) return null;
                      const b = payload[0].payload as (typeof timeline_buckets)[number];
                      return (
                        <div className="rounded-lg border border-[#E2E8F0] bg-white p-3 shadow-pop text-xs">
                          <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-[#F1F5F9]">
                            <span className="font-semibold text-[#0F172A]">Window: {label}</span>
                            <Badge variant="outline">{b.batch_count} batches</Badge>
                          </div>
                          <div className="space-y-1 tabular-nums">
                            <div className="flex justify-between gap-5">
                              <span className="text-[#64748B]">Total Batch Value</span>
                              <span className="font-medium text-[#0F172A]">{fmtUSD(b.total_value_usd)}</span>
                            </div>
                            <div className="flex justify-between gap-5">
                              <span className="text-[#64748B]">Exposure at Risk</span>
                              <span className="font-semibold text-[#B91C1C]">{fmtUSD(b.exposure_usd)}</span>
                            </div>
                            <div className="flex justify-between gap-5">
                              <span className="text-[#64748B]">Total Units</span>
                              <span className="font-medium text-[#0F172A]">{fmtNum(b.total_units)}</span>
                            </div>
                            <div className="flex justify-between gap-5">
                              <span className="text-[#64748B]">Likely to Expire</span>
                              <span className="font-semibold text-[#B45309]">{fmtNum(b.likely_expire_units)} units</span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  {timelineMetric === 'value' ? (
                    <>
                      <Bar
                        dataKey="total_value_usd"
                        name="Total Batch Value"
                        fill="#CBD5E1"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={34}
                      />
                      <Bar
                        dataKey="exposure_usd"
                        name="Exposure at Risk"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={34}
                      >
                        {timeline_buckets.map((entry) => (
                          <Cell
                            key={entry.bucket}
                            fill={BUCKET_COLORS[entry.bucket] ?? CHART_COLORS.primary}
                          />
                        ))}
                      </Bar>
                    </>
                  ) : (
                    <>
                      <Bar
                        dataKey="total_units"
                        name="Total Units"
                        fill="#CBD5E1"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={34}
                      />
                      <Bar
                        dataKey="likely_expire_units"
                        name="Likely to Expire Units"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={34}
                      >
                        {timeline_buckets.map((entry) => (
                          <Cell
                            key={entry.bucket}
                            fill={BUCKET_COLORS[entry.bucket] ?? CHART_COLORS.primary}
                          />
                        ))}
                      </Bar>
                    </>
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F1F5F9] pt-2.5 text-[11px] text-[#64748B]">
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#CBD5E1]" />
                  {timelineMetric === 'value' ? 'Total Inventory Value' : 'Total On-Hand Units'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#DC2626]" />
                  {timelineMetric === 'value' ? 'Projected Write-off Exposure' : 'Likely-to-Expire Units'}
                </span>
              </div>
              <span className="tabular-nums">Sorted by remaining shelf-life bucket</span>
            </div>
          </CardContent>
        </Card>

        {/* Chart 2: Exposure by Therapeutic Class */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Expiry Exposure by Therapeutic Class</CardTitle>
            <CardDescription>
              Projected write-off value (USD) concentrated by WHO EML class
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-4">
              <div className="sm:col-span-6 h-[240px] relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={exposure_by_class}
                      dataKey="exposure_usd"
                      nameKey="therapeutic_class"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={88}
                      paddingAngle={2}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    >
                      {exposure_by_class.map((entry, idx) => (
                        <Cell
                          key={entry.therapeutic_class}
                          fill={CLASS_DONUT_COLORS[idx % CLASS_DONUT_COLORS.length]}
                          cursor="pointer"
                          onClick={() =>
                            setClassFilter(
                              classFilter === entry.therapeutic_class ? 'all' : entry.therapeutic_class,
                            )
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload?.length) return null;
                        const item = payload[0].payload as (typeof exposure_by_class)[number];
                        return (
                          <div className="rounded-lg border border-[#E2E8F0] bg-white p-2.5 shadow-pop text-xs tabular-nums">
                            <p className="font-semibold text-[#0F172A] mb-1">{item.therapeutic_class}</p>
                            <p className="text-[#B91C1C] font-semibold">{fmtUSD(item.exposure_usd)} exposure</p>
                            <p className="text-[#64748B]">
                              {fmtNum(item.likely_expire_units)} units · {item.batch_count} batches ({fmtPct(item.share_pct)})
                            </p>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[11px] font-medium text-[#64748B]">
                    At risk
                  </span>
                  <span className="text-base font-semibold text-[#0F172A] tabular-nums">
                    {fmtUSDCompact(totalClassExposure)}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-6 space-y-2">
                {exposure_by_class.map((item, idx) => {
                  const active = classFilter === item.therapeutic_class;
                  return (
                    <button
                      key={item.therapeutic_class}
                      type="button"
                      onClick={() =>
                        setClassFilter(active ? 'all' : item.therapeutic_class)
                      }
                      className={cn(
                        'w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors border',
                        active
                          ? 'bg-[#EEF4F9] border-[#CFE0EE]'
                          : 'bg-transparent border-transparent hover:bg-[#F6F8FA]',
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CLASS_DONUT_COLORS[idx % CLASS_DONUT_COLORS.length] }}
                        />
                        <span className="text-xs text-[#1E293B] font-medium truncate">
                          {item.therapeutic_class}
                        </span>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-semibold text-[#0F172A]">
                          {fmtUSD(item.exposure_usd)}
                        </div>
                        <div className="text-[10px] text-[#64748B]">
                          {fmtPct(item.share_pct, 1)} · {item.batch_count} lots
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* FEFO & Remaining-Shelf-Life Order Cap Explanation Panel */}
      <Card className="border-[#CFE0EE] bg-[#EEF4F9]/55">
        <CardContent className="p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand" dot>
                  FEFO & Remaining-Shelf-Life Order Cap
                </Badge>
                <span className="text-xs font-medium text-[#0C3B66]">
                  How PharmaFlow prevents future pharmaceutical expiry write-offs
                </span>
              </div>
              <div className="inline-flex flex-wrap items-center gap-2 rounded-md border border-[#CFE0EE] bg-white px-3.5 py-2 font-mono text-xs sm:text-sm font-medium text-[#0C3B66]">
                <span>{fefo_explanation.equation || 'Q* = min(Q_EOQ, max(0, D_RSL - I_hat_L))'}</span>
              </div>
              <p className="text-xs text-[#334155] leading-relaxed">
                {fefo_explanation.description ||
                  'Before issuing a replenishment order, PharmaFlow caps the Economic Order Quantity (Q_EOQ) by the maximum sellable demand during an incoming batch’s Remaining Shelf Life (D_RSL) minus projected on-hand stock at arrival (I_hat_L). Existing warehouse stock is dispatched strictly First-Expired, First-Out (FEFO), while Category I Vital medicines retain an override floor to protect patient continuity.'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0 lg:w-[340px]">
              <div className="rounded-lg border border-[#DCE9F4] bg-white p-3 text-center">
                <div className="text-[11px] font-medium text-[#64748B]">
                  SKUs capped
                </div>
                <div className="mt-1 text-lg font-semibold text-[#0C3B66] tabular-nums">
                  {fmtNum(fefo_explanation.skus_capped_count)}
                </div>
              </div>
              <div className="rounded-lg border border-[#DCE9F4] bg-white p-3 text-center">
                <div className="text-[11px] font-medium text-[#64748B]">
                  Vital overrides
                </div>
                <div className="mt-1 text-lg font-semibold text-[#B45309] tabular-nums">
                  {fmtNum(fefo_explanation.vital_overrides_count)}
                </div>
              </div>
              <div className="rounded-lg border border-[#D4EEEA] bg-white p-3 text-center">
                <div className="text-[11px] font-medium text-[#64748B]">
                  Est. savings/yr
                </div>
                <div className="mt-1 text-lg font-semibold text-[#2F8F7F] tabular-nums">
                  {fmtUSDCompact(fefo_explanation.projected_annual_savings_usd)}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Batch-Level Risk Table */}
      <Card>
        <CardHeader
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={<Download className="h-3.5 w-3.5" />}
              onClick={handleExportCSV}
              disabled={!filteredLots.length}
            >
              Export CSV
            </Button>
          }
        >
          <CardTitle>Batch-Level Expiry Risk Matrix (FEFO Dispatch Queue)</CardTitle>
          <CardDescription>
            Showing {fmtNum(filteredLots.length)} of {fmtNum(data.lots.length)} tracked warehouse lots — ordered by FEFO priority
          </CardDescription>
        </CardHeader>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-3 border-b border-[#F1F5F9] bg-[#F6F8FA]/70">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product, SKU, or LOT-YYYY-XXXX..."
            icon={<Search className="h-3.5 w-3.5" />}
            containerClassName="w-full sm:w-64"
          />
          <Select
            aria-label="Filter by Risk Level"
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value)}
            containerClassName="w-full sm:w-40"
            options={[
              { value: 'all', label: 'All Risk Levels' },
              { value: 'Critical', label: 'Critical' },
              { value: 'High', label: 'High' },
              { value: 'Medium', label: 'Medium' },
              { value: 'Low', label: 'Low' },
            ]}
          />
          <Select
            aria-label="Filter by Therapeutic Class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            containerClassName="w-full sm:w-52"
            options={[
              { value: 'all', label: 'All Therapeutic Classes' },
              ...THERAPEUTIC_CLASSES.map((c) => ({ value: c, label: c })),
            ]}
          />
          {(search || riskFilter !== 'all' || classFilter !== 'all') && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setRiskFilter('all');
                setClassFilter('all');
              }}
            >
              Clear filters
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          {filteredLots.length === 0 ? (
            <EmptyState
              icon={<Clock className="h-5 w-5" />}
              title="No matching batches found"
              description="Adjust your search query, risk level, or therapeutic class filter."
            />
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B]">
                  <SortableTh label="FEFO" sortKey="fefo_priority" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                  <SortableTh label="Product name" sortKey="product_name" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                  <SortableTh label="Batch / Lot #" sortKey="lot_id" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                  <SortableTh label="Available qty" sortKey="available_qty" activeKey={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
                  <SortableTh label="Expiration" sortKey="expiration_date" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                  <SortableTh label="Rem. shelf life" sortKey="remaining_shelf_life_days" activeKey={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
                  <SortableTh
                    label="Sell-through vs likely to expire"
                    sortKey="likely_to_expire_qty"
                    activeKey={sortKey}
                    dir={sortDir}
                    onSort={toggleSort}
                  />
                  <SortableTh label="Est. exposure" sortKey="financial_exposure_usd" activeKey={sortKey} dir={sortDir} onSort={toggleSort} align="right" />
                  <SortableTh label="Risk" sortKey="risk_level" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {filteredLots.map((lot) => (
                  <ExpiryRow key={lot.lot_id} lot={lot} />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>
    </div>
  );
}

function SortableTh({
  label,
  sortKey,
  activeKey,
  dir,
  onSort,
  align = 'left',
}: {
  label: string;
  sortKey: SortKey;
  activeKey: SortKey;
  dir: 'asc' | 'desc';
  onSort: (k: SortKey) => void;
  align?: 'left' | 'right';
}) {
  const active = activeKey === sortKey;
  return (
    <th className={cn('px-4 py-2.5 whitespace-nowrap select-none', align === 'right' && 'text-right')}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 hover:text-[#0F172A] transition-colors',
          active && 'text-[#0C3B66] font-semibold',
          align === 'right' && 'flex-row-reverse',
        )}
      >
        <span>{label}</span>
        {active ? (
          dir === 'asc' ? (
            <ArrowUp className="h-3 w-3 text-[#0C3B66]" />
          ) : (
            <ArrowDown className="h-3 w-3 text-[#0C3B66]" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 text-[#CBD5E1]" />
        )}
      </button>
    </th>
  );
}

function ExpiryRow({ lot }: { lot: ExpiryLot }) {
  const total = Math.max(lot.available_qty, 1);
  const sellPct = Math.min(100, Math.max(0, (lot.projected_sell_through_qty / total) * 100));
  const expirePct = Math.min(100 - sellPct, Math.max(0, (lot.likely_to_expire_qty / total) * 100));
  const hasExpireRisk = lot.likely_to_expire_qty > 0;

  return (
    <tr className="hover:bg-[#F6F8FA] transition-colors">
      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
        <span
          className={cn(
            'inline-flex items-center justify-center min-w-[28px] rounded-md px-1.5 py-0.5 text-[11px] font-semibold border',
            lot.fefo_priority <= 5
              ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
              : lot.fefo_priority <= 15
                ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                : 'bg-[#F6F8FA] text-[#475569] border-[#E2E8F0]',
          )}
        >
          #{lot.fefo_priority}
        </span>
      </td>
      <td className="px-4 py-3 min-w-[200px]">
        <div className="font-medium text-[#0F172A]">{lot.product_name}</div>
        <div className="text-[11px] text-[#64748B] flex items-center gap-1.5 mt-0.5">
          <span className="font-mono">{lot.sku_id}</span>
          <span>·</span>
          <span>{lot.therapeutic_class}</span>
        </div>
      </td>
      <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] font-medium text-[#1E293B]">
        {lot.lot_id}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums font-medium text-[#0F172A]">
        {fmtNum(lot.available_qty)}
        <div className="text-[10px] text-[#64748B] font-normal">
          @ {fmtUSD2(lot.unit_cost_usd)}
        </div>
      </td>
      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[#1E293B]">
        {fmtDate(lot.expiration_date)}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums">
        <span
          className={cn(
            'font-semibold',
            lot.remaining_shelf_life_days <= 30
              ? 'text-[#B91C1C]'
              : lot.remaining_shelf_life_days <= 60
                ? 'text-[#B45309]'
                : 'text-[#0F172A]',
          )}
        >
          {fmtNum(lot.remaining_shelf_life_days)}d
        </span>
      </td>
      <td className="px-4 py-3 min-w-[210px]">
        <div className="flex items-center justify-between text-[11px] tabular-nums mb-1">
          <span className="text-[#1F7A63] font-medium">
            {fmtNum(lot.projected_sell_through_qty)} sold
          </span>
          {hasExpireRisk ? (
            <span className="inline-flex items-center rounded px-1.5 py-0.2 bg-[#FEF2F2] text-[#B91C1C] font-semibold border border-[#FECACA]">
              {fmtNum(lot.likely_to_expire_qty)} at risk
            </span>
          ) : (
            <span className="text-[#64748B]">0 at risk</span>
          )}
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden flex">
          <div
            className="h-full bg-[#2F8F7F] transition-all"
            style={{ width: `${sellPct}%` }}
            title={`Projected Sell-Through: ${fmtNum(lot.projected_sell_through_qty)} units`}
          />
          {expirePct > 0 && (
            <div
              className="h-full bg-[#DC2626] transition-all"
              style={{ width: `${expirePct}%` }}
              title={`Likely to Expire: ${fmtNum(lot.likely_to_expire_qty)} units`}
            />
          )}
        </div>
        {lot.recommended_action ? (
          <div className="mt-1 text-[10px] text-[#64748B] truncate max-w-[230px]" title={lot.recommended_action}>
            {lot.recommended_action}
          </div>
        ) : null}
      </td>
      <td className="px-4 py-3 whitespace-nowrap text-right tabular-nums">
        <span
          className={cn(
            'font-semibold',
            lot.financial_exposure_usd > 0 ? 'text-[#B91C1C]' : 'text-[#64748B]',
          )}
        >
          {fmtUSD(lot.financial_exposure_usd)}
        </span>
      </td>
      <td className="px-4 py-3 whitespace-nowrap">
        <Badge variant={statusVariant(lot.risk_level)} dot>
          {lot.risk_level}
        </Badge>
      </td>
    </tr>
  );
}
