import { useNavigate } from 'react-router-dom';
import {
  Package,
  DollarSign,
  AlertTriangle,
  CalendarClock,
  Ship,
  CheckCircle2,
  ArrowUpRight,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { fmtCompact, fmtNum, fmtPct, fmtUSD, fmtUSDCompact } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartSkeleton,
  KpiCard,
  KpiRowSkeleton,
  SyntheticBanner,
  TableSkeleton,
  statusVariant,
} from '@/components/ui';

const HEALTH_COLORS: Record<string, string> = {
  Healthy: '#2F8F7F',
  Watch: '#D97706',
  'Low Stock': '#DC2626',
  Expiring: '#0C3B66',
};

const CLASS_COLORS = ['#0C3B66', '#2F8F7F', '#3B6E9C', '#5CA89B', '#64748B'];

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E2E8F0',
  borderRadius: '8px',
  fontSize: '12px',
  boxShadow: '0 10px 28px -8px rgba(15, 23, 42, 0.12)',
};

export default function ExecutiveOverview() {
  const navigate = useNavigate();
  const { data, loading, reload } = useApi(() => api.overview(), []);

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <SyntheticBanner />
        <KpiRowSkeleton count={6} />
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-7"><ChartSkeleton height="h-72" /></div>
          <div className="xl:col-span-5"><ChartSkeleton height="h-72" /></div>
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  if (!data) return null;

  const { kpis } = data;

  return (
    <div className="space-y-5">
      {/* Subtle Academic / Calibrated Synthetic Context Banner */}
      <SyntheticBanner dataOrigin={data.data_origin} />

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard
          label="Total SKUs"
          value={fmtNum(kpis.total_skus)}
          subtitle="Somali EML 2019 · 5 oral classes"
          delta="100% Oral"
          deltaType="neutral"
          tone="brand"
          icon={<Package className="h-4 w-4" />}
          onClick={() => navigate('/inventory')}
        />
        <KpiCard
          label="Inventory Value"
          value={fmtUSDCompact(kpis.total_inventory_value)}
          subtitle={`${fmtCompact(kpis.total_on_hand_units)} total units on hand`}
          delta="Wholesale cost"
          deltaType="positive"
          tone="teal"
          icon={<DollarSign className="h-4 w-4" />}
          onClick={() => navigate('/inventory')}
        />
        <KpiCard
          label="Stockout Risk"
          value={`${kpis.stockout_risk_count} SKUs`}
          subtitle={`${kpis.critical_vital_alerts} Vital (V) items below ROP`}
          delta={fmtPct(kpis.stockout_risk_pct)}
          deltaType={kpis.stockout_risk_count > 6 ? 'negative' : 'neutral'}
          tone="critical"
          icon={<AlertTriangle className="h-4 w-4" />}
          onClick={() => navigate('/replenishment')}
        />
        <KpiCard
          label="Expiring Value (90d)"
          value={fmtUSDCompact(kpis.expiring_90d_value)}
          subtitle={`${fmtNum(kpis.expiring_90d_units)} likely-to-expire units`}
          delta="FEFO tracked"
          deltaType="negative"
          tone="warning"
          icon={<CalendarClock className="h-4 w-4" />}
          onClick={() => navigate('/expiry')}
        />
        <KpiCard
          label="Average Lead Time"
          value={`${kpis.avg_lead_time_days.toFixed(1)}d`}
          subtitle="Berbera Port → Hargeisa · U(45, 90)"
          delta="σL = 13.0d"
          deltaType="neutral"
          tone="neutral"
          icon={<Ship className="h-4 w-4" />}
          onClick={() => navigate('/settings')}
        />
        <KpiCard
          label="Order Fill Rate"
          value={fmtPct(kpis.order_fill_rate_pct)}
          subtitle="FY 2025 volume fulfillment"
          delta="Target ≥ 95%"
          deltaType={kpis.order_fill_rate_pct >= 95 ? 'positive' : 'negative'}
          tone="teal"
          icon={<CheckCircle2 className="h-4 w-4" />}
          onClick={() => navigate('/simulation')}
        />
      </div>

      {/* Primary Analytics Row: Demand Trend (7 cols) + Health Distribution Donut (5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7">
          <CardHeader
            action={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void reload()}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh
              </Button>
            }
          >
            <CardTitle>Demand Trends Over Time</CardTitle>
            <CardDescription>
              Monthly aggregate demand vs fulfilled volume (units) · Gu (Apr–Jun) &amp; Deyr (Oct–Nov) seasonal peaks
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.demand_trends} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="pfDemandFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0C3B66" stopOpacity={0.12} />
                      <stop offset="95%" stopColor="#0C3B66" stopOpacity={0.01} />
                    </linearGradient>
                    <linearGradient id="pfFulfilledFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2F8F7F" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#2F8F7F" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => fmtCompact(v)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value: number, name: string) => [
                      `${fmtNum(value)} units`,
                      name === 'demand_units' ? 'Total Demand' : 'Fulfilled Volume',
                    ]}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    formatter={(v) => (v === 'demand_units' ? 'Aggregate Demand' : 'Fulfilled Volume')}
                  />
                  <Area
                    type="monotone"
                    dataKey="demand_units"
                    stroke="#0C3B66"
                    strokeWidth={1.75}
                    strokeDasharray="4 3"
                    fill="url(#pfDemandFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="fulfilled_units"
                    stroke="#2F8F7F"
                    strokeWidth={2}
                    fill="url(#pfFulfilledFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader>
            <CardTitle>Inventory Health Distribution</CardTitle>
            <CardDescription>
              Portfolio breakdown across Healthy, Watch, Low Stock, and Expiring status
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-60 relative">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.health_distribution}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={84}
                      paddingAngle={2.5}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    >
                      {data.health_distribution.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={HEALTH_COLORS[entry.status] ?? '#94A3B8'}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      formatter={(val: number, name: string) => [`${val} SKUs`, name]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-semibold text-[#0F172A] tabular-nums">{kpis.total_skus}</span>
                  <span className="text-[11px] text-[#64748B]">Active SKUs</span>
                </div>
              </div>

              <div className="space-y-2">
                {data.health_distribution.map((bucket) => {
                  const pct = (bucket.count / Math.max(1, kpis.total_skus)) * 100;
                  return (
                    <button
                      key={bucket.status}
                      type="button"
                      onClick={() => navigate(`/inventory?health=${encodeURIComponent(bucket.status)}`)}
                      className="w-full flex items-center justify-between gap-2 rounded-md border border-[#E2E8F0]/75 hover:border-[#0C3B66]/35 hover:bg-[#F6F8FA] px-3 py-2 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: HEALTH_COLORS[bucket.status] ?? '#94A3B8' }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#0F172A]">{bucket.status}</div>
                          <div className="text-[11px] text-[#64748B] tabular-nums">
                            {fmtUSDCompact(bucket.value_usd)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-semibold text-[#0F172A] tabular-nums">
                          {bucket.count} SKUs
                        </div>
                        <div className="text-[11px] text-[#64748B] tabular-nums">{pct.toFixed(0)}%</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Analytics Row: Value by Therapeutic Class + Stockout Risk by ABC-VED */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-6">
          <CardHeader>
            <CardTitle>Inventory Value by Therapeutic Class</CardTitle>
            <CardDescription>
              Working capital allocation across the 5 Somali EML oral therapeutic groups (USD)
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.value_by_class}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={(v) => fmtUSDCompact(v)}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="therapeutic_class"
                    width={142}
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value: number) => [fmtUSD(value), 'Inventory Value']}
                  />
                  <Bar dataKey="inventory_value_usd" radius={[0, 4, 4, 0]} barSize={20}>
                    {data.value_by_class.map((entry, idx) => (
                      <Cell key={entry.therapeutic_class} fill={CLASS_COLORS[idx % CLASS_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-6">
          <CardHeader>
            <CardTitle>Stockout Risk Overview by ABC-VED Category</CardTitle>
            <CardDescription>
              Healthy vs at-risk SKU counts across Category I (99% CSL), II (95% CSL), and III (90% CSL)
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.stockout_risk_by_abc_ved}
                  margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#334155' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    width={32}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    formatter={(value: number, name: string) => [
                      `${value} SKUs`,
                      name === 'healthy_skus' ? 'Healthy Position' : 'At Risk (< ROP)',
                    ]}
                  />
                  <Legend
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                    formatter={(v) => (v === 'healthy_skus' ? 'Healthy Position' : 'At Risk (< ROP)')}
                  />
                  <Bar dataKey="healthy_skus" stackId="a" fill="#0C3B66" radius={[0, 0, 3, 3]} barSize={40} />
                  <Bar dataKey="at_risk_skus" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} barSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Action Row: Top 5 Highest-Risk Products + Recent Procurement Recommendations */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-7">
          <CardHeader
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigate('/inventory')}
                icon={<ArrowUpRight className="h-3.5 w-3.5" />}
              >
                All 50 SKUs
              </Button>
            }
          >
            <CardTitle>Top 5 Highest-Risk Products</CardTitle>
            <CardDescription>
              Click any medicine to inspect stock position, batches, and demand history
            </CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B]">
                  <th className="py-2.5 pl-5 pr-3">Medicine</th>
                  <th className="py-2.5 px-3">ABC-VED</th>
                  <th className="py-2.5 px-3 text-right">On-Hand / ROP</th>
                  <th className="py-2.5 px-3 text-right">Cover</th>
                  <th className="py-2.5 pl-3 pr-5 text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-xs">
                {data.top_risk_products.slice(0, 5).map((p) => (
                  <tr
                    key={p.sku_id}
                    onClick={() => navigate(`/inventory?sku=${encodeURIComponent(p.sku_id)}`)}
                    className="hover:bg-[#F6F8FA] cursor-pointer transition-colors"
                  >
                    <td className="py-3 pl-5 pr-3">
                      <div className="font-medium text-[#0F172A]">{p.product_name}</div>
                      <div className="text-[11px] text-[#64748B]">
                        <span className="font-mono text-[#0C3B66]">{p.sku_id}</span> · {p.therapeutic_class}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant={statusVariant(p.abc_ved_category)}>
                        {p.abc_class}{p.ved_class} · {p.abc_ved_category}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <span className="font-semibold text-[#0F172A]">{fmtNum(p.on_hand_qty)}</span>
                      <span className="text-[#94A3B8]"> / {fmtNum(p.rop)}</span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-medium text-[#B91C1C]">
                      {p.days_of_cover.toFixed(1)}d
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right">
                      <Badge variant={statusVariant(p.risk_severity)} dot>
                        {p.risk_type}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="xl:col-span-5 flex flex-col">
          <CardHeader
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/replenishment')}
                icon={<ArrowUpRight className="h-3.5 w-3.5" />}
              >
                PO Workbench
              </Button>
            }
          >
            <CardTitle>Recent Procurement Recommendations</CardTitle>
            <CardDescription>
              FEFO-capped &amp; Vital-Override protected purchase order queue
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0 flex-1">
            <ul className="divide-y divide-[#F1F5F9]">
              {data.recent_recommendations.slice(0, 6).map((rec) => (
                <li
                  key={rec.sku_id}
                  onClick={() => navigate(`/replenishment?sku=${encodeURIComponent(rec.sku_id)}`)}
                  className="px-5 py-3 hover:bg-[#F6F8FA] cursor-pointer transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-medium text-[#0C3B66]">
                        {rec.sku_id}
                      </span>
                      <span className="text-xs font-medium text-[#0F172A] truncate">
                        {rec.product_name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#64748B] truncate">
                      {rec.supplier} · {rec.abc_ved_category}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-[#0F172A] tabular-nums">
                      {fmtNum(rec.recommended_qty)} units · {fmtUSD(rec.estimated_cost_usd)}
                    </div>
                    <div className="mt-1 flex items-center justify-end gap-1.5">
                      <Badge variant={statusVariant(rec.urgency)}>{rec.urgency}</Badge>
                      <Badge variant={statusVariant(rec.approval_status)}>{rec.approval_status}</Badge>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
