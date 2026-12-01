import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Download,
  RotateCcw,
  Package,
  DollarSign,
  AlertTriangle,
  Clock,
  TrendingUp,
  ClipboardCheck,
  ShieldAlert,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import {
  cn,
  downloadText,
  fmtCompact,
  fmtDate,
  fmtNum,
  fmtNum1,
  fmtUSD,
  fmtUSD2,
  fmtUSDCompact,
  toCSV,
} from '@/lib/utils';
import {
  DEMAND_PROFILES,
  THERAPEUTIC_CLASSES,
  type InventoryDetailResponse,
  type InventorySku,
} from '@/types/pharmaflow';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Drawer,
  EmptyState,
  Input,
  KpiCard,
  KpiRowSkeleton,
  Select,
  Skeleton,
  SyntheticBanner,
  TableSkeleton,
  statusVariant,
  useToast,
} from '@/components/ui';

type SortKey =
  | 'sku_id'
  | 'product_name'
  | 'therapeutic_class'
  | 'abc_ved_category'
  | 'on_hand_qty'
  | 'rop'
  | 'days_of_cover'
  | 'inventory_value_usd'
  | 'nearest_expiry_days';

export default function InventoryManagement() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [therapeuticClass, setTherapeuticClass] = useState('all');
  const [abcVed, setAbcVed] = useState('all');
  const [demandProfile, setDemandProfile] = useState('all');
  const [healthStatus, setHealthStatus] = useState(searchParams.get('health') ?? 'all');

  const [sortKey, setSortKey] = useState<SortKey>('days_of_cover');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [selectedSkuId, setSelectedSkuId] = useState<string | null>(searchParams.get('sku'));
  const [detail, setDetail] = useState<InventoryDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const { data, loading } = useApi(() => api.inventory(), []);

  useEffect(() => {
    const skuParam = searchParams.get('sku');
    const searchParam = searchParams.get('search');
    const healthParam = searchParams.get('health');
    if (skuParam) setSelectedSkuId(skuParam);
    if (searchParam !== null) setSearch(searchParam);
    if (healthParam) setHealthStatus(healthParam);
  }, [searchParams]);

  useEffect(() => {
    if (!selectedSkuId) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    api
      .inventoryDetail(selectedSkuId)
      .then((res) => {
        if (active) setDetail(res.data);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSkuId]);

  const filtered = useMemo(() => {
    const items = data?.items ?? [];
    const q = search.trim().toLowerCase();
    const list = items.filter((item) => {
      if (
        q &&
        !(
          item.sku_id.toLowerCase().includes(q) ||
          item.product_name.toLowerCase().includes(q) ||
          item.generic_name.toLowerCase().includes(q) ||
          item.supplier.toLowerCase().includes(q)
        )
      ) {
        return false;
      }
      if (therapeuticClass !== 'all' && item.therapeutic_class !== therapeuticClass) return false;
      if (abcVed !== 'all' && item.abc_ved_category !== abcVed) return false;
      if (demandProfile !== 'all' && item.demand_profile !== demandProfile) return false;
      if (healthStatus !== 'all' && item.health_status !== healthStatus) return false;
      return true;
    });

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const an = av === null || av === undefined ? 999999 : av;
      const bn = bv === null || bv === undefined ? 999999 : bv;
      let cmp = 0;
      if (typeof an === 'number' && typeof bn === 'number') cmp = an - bn;
      else cmp = String(an).localeCompare(String(bn));
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [data, search, therapeuticClass, abcVed, demandProfile, healthStatus, sortKey, sortDir]);

  const filteredStats = useMemo(() => {
    return {
      count: filtered.length,
      value: filtered.reduce((s, i) => s + i.inventory_value_usd, 0),
      units: filtered.reduce((s, i) => s + i.on_hand_qty, 0),
      lowStock: filtered.filter((i) => i.health_status === 'Low Stock' || i.inventory_position < i.rop).length,
      expiring: filtered.filter((i) => (i.nearest_expiry_days ?? 999) <= 90).length,
    };
  }, [filtered]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'days_of_cover' || key === 'nearest_expiry_days' || key === 'sku_id' ? 'asc' : 'desc');
    }
  };

  const sortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 text-[#94A3B8]" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#0C3B66]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#0C3B66]" />
    );
  };

  const resetFilters = () => {
    setSearch('');
    setTherapeuticClass('all');
    setAbcVed('all');
    setDemandProfile('all');
    setHealthStatus('all');
    setSearchParams({});
  };

  const closeDrawer = () => {
    setSelectedSkuId(null);
    if (searchParams.has('sku')) {
      const next = new URLSearchParams(searchParams);
      next.delete('sku');
      setSearchParams(next, { replace: true });
    }
  };

  const openDrawer = (sku: InventorySku) => {
    setSelectedSkuId(sku.sku_id);
  };

  const handleExportCsv = () => {
    const csv = toCSV(
      filtered.map((s) => ({
        sku_id: s.sku_id,
        product_name: s.product_name,
        therapeutic_class: s.therapeutic_class,
        abc_class: s.abc_class,
        ved_class: s.ved_class,
        abc_ved_category: s.abc_ved_category,
        demand_profile: s.demand_profile,
        on_hand_qty: s.on_hand_qty,
        on_order_qty: s.on_order_qty,
        rop: s.rop,
        safety_stock: s.safety_stock,
        days_of_cover: s.days_of_cover,
        unit_cost_usd: s.unit_cost_usd,
        inventory_value_usd: s.inventory_value_usd,
        nearest_expiry_date: s.nearest_expiry_date ?? '',
        health_status: s.health_status,
        supplier: s.supplier,
      })),
    );
    downloadText('pharmaflow_inventory_50sku.csv', csv);
    toast({
      title: 'Inventory exported',
      description: `Downloaded ${filtered.length} SKU records as CSV.`,
      tone: 'success',
    });
  };

  const hasActiveFilters =
    search.trim() !== '' ||
    therapeuticClass !== 'all' ||
    abcVed !== 'all' ||
    demandProfile !== 'all' ||
    healthStatus !== 'all';

  return (
    <div className="space-y-5">
      <SyntheticBanner dataOrigin={data?.data_origin} />

      {/* Top KPI Summary Strip */}
      {loading && !data ? (
        <KpiRowSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="SKUs Displayed"
            value={`${filteredStats.count} / ${data?.total_count ?? 50}`}
            subtitle={`${fmtCompact(filteredStats.units)} units currently on hand`}
            tone="brand"
            icon={<Package className="h-4 w-4" />}
          />
          <KpiCard
            label="Filtered Stock Value"
            value={fmtUSDCompact(filteredStats.value)}
            subtitle="Valued at wholesale unit acquisition cost"
            tone="teal"
            icon={<DollarSign className="h-4 w-4" />}
          />
          <KpiCard
            label="Below Reorder Point"
            value={`${filteredStats.lowStock} SKUs`}
            subtitle="Inventory position beneath probabilistic ROP"
            tone="critical"
            icon={<AlertTriangle className="h-4 w-4" />}
          />
          <KpiCard
            label="Near-Expiry Batches (≤90d)"
            value={`${filteredStats.expiring} SKUs`}
            subtitle="Containing ≥1 lot expiring within 90 days"
            tone="warning"
            icon={<Clock className="h-4 w-4" />}
          />
        </div>
      )}

      {/* Search & Filter Toolbar + Full 50-SKU Table */}
      {loading && !data ? (
        <TableSkeleton rows={10} />
      ) : (
        <Card>
          <CardHeader
            action={
              <div className="flex items-center gap-2">
                {hasActiveFilters ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetFilters}
                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                  >
                    Reset
                  </Button>
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleExportCsv}
                  icon={<Download className="h-3.5 w-3.5" />}
                >
                  Export CSV
                </Button>
              </div>
            }
          >
            <CardTitle>50-SKU Essential Medicines Inventory Register</CardTitle>
            <CardDescription>
              Click any row to open the SKU Detail Drawer with batch FEFO lots, 30-day velocity, and replenishment parameters
            </CardDescription>
          </CardHeader>

          {/* Filter bar */}
          <div className="px-5 py-3 border-b border-[#E2E8F0] bg-[#F6F8FA] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5">
            <div className="lg:col-span-4">
              <Input
                icon={<Search className="h-3.5 w-3.5" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU ID, medicine, generic, or supplier…"
              />
            </div>
            <div className="lg:col-span-2">
              <Select
                aria-label="Filter by therapeutic class"
                value={therapeuticClass}
                onChange={(e) => setTherapeuticClass(e.target.value)}
                options={[
                  { value: 'all', label: 'All Classes (5)' },
                  ...THERAPEUTIC_CLASSES.map((c) => ({ value: c, label: c })),
                ]}
              />
            </div>
            <div className="lg:col-span-2">
              <Select
                aria-label="Filter by ABC-VED category"
                value={abcVed}
                onChange={(e) => setAbcVed(e.target.value)}
                options={[
                  { value: 'all', label: 'All ABC-VED' },
                  { value: 'Category I', label: 'Category I (99% CSL)' },
                  { value: 'Category II', label: 'Category II (95% CSL)' },
                  { value: 'Category III', label: 'Category III (90% CSL)' },
                ]}
              />
            </div>
            <div className="lg:col-span-2">
              <Select
                aria-label="Filter by demand profile"
                value={demandProfile}
                onChange={(e) => setDemandProfile(e.target.value)}
                options={[
                  { value: 'all', label: 'All Profiles' },
                  ...DEMAND_PROFILES.map((p) => ({ value: p, label: p })),
                ]}
              />
            </div>
            <div className="lg:col-span-2">
              <Select
                aria-label="Filter by health status"
                value={healthStatus}
                onChange={(e) => setHealthStatus(e.target.value)}
                options={[
                  { value: 'all', label: 'All Health States' },
                  { value: 'Healthy', label: 'Healthy' },
                  { value: 'Watch', label: 'Watch' },
                  { value: 'Low Stock', label: 'Low Stock' },
                  { value: 'Expiring', label: 'Expiring' },
                ]}
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <CardContent>
              <EmptyState
                title="No SKUs match the active filters"
                description="Try clearing your search query or relaxing the therapeutic class / health filter."
                action={
                  <Button variant="secondary" size="sm" onClick={resetFilters}>
                    Reset all filters
                  </Button>
                }
              />
            </CardContent>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B] select-none">
                    <th className="py-2.5 pl-5 pr-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('sku_id')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        SKU / Medicine {sortIcon('sku_id')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('therapeutic_class')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Class {sortIcon('therapeutic_class')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('abc_ved_category')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        ABC-VED {sortIcon('abc_ved_category')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3">Profile</th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('on_hand_qty')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        On-Hand {sortIcon('on_hand_qty')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('rop')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        ROP / SS {sortIcon('rop')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('days_of_cover')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Cover {sortIcon('days_of_cover')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('inventory_value_usd')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Value {sortIcon('inventory_value_usd')}
                      </button>
                    </th>
                    <th className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('nearest_expiry_days')}
                        className="inline-flex items-center gap-1 hover:text-[#0F172A]"
                      >
                        Nearest Exp {sortIcon('nearest_expiry_days')}
                      </button>
                    </th>
                    <th className="py-2.5 pl-3 pr-5 text-right">Health</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-xs">
                  {filtered.map((s) => {
                    const belowRop = s.inventory_position < s.rop;
                    const nearExp = (s.nearest_expiry_days ?? 999) <= 60;
                    return (
                      <tr
                        key={s.sku_id}
                        onClick={() => openDrawer(s)}
                        className={cn(
                          'hover:bg-[#F6F8FA] cursor-pointer transition-colors',
                          selectedSkuId === s.sku_id && 'bg-[#EEF4F9]/75',
                        )}
                      >
                        <td className="py-3 pl-5 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-medium text-[#0C3B66] shrink-0">
                              {s.sku_id}
                            </span>
                            <span className="font-medium text-[#0F172A] truncate max-w-[210px]">
                              {s.product_name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate max-w-[270px] tabular-nums">
                            {s.dosage_form} · {fmtUSD2(s.unit_cost_usd)}/unit · {s.batch_count} lots
                          </div>
                        </td>
                        <td className="py-3 px-3 text-[#475569] whitespace-nowrap">
                          {s.therapeutic_class}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Badge variant={statusVariant(s.abc_ved_category)}>
                            {s.abc_class}{s.ved_class} · {s.abc_ved_category.replace('Category ', 'Cat ')}
                          </Badge>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <Badge variant="outline">{s.demand_profile}</Badge>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-[#0F172A]">{fmtNum(s.on_hand_qty)}</div>
                          {s.on_order_qty > 0 ? (
                            <div className="text-[11px] text-[#2F8F7F]">+{fmtNum(s.on_order_qty)} on order</div>
                          ) : (
                            <div className="text-[11px] text-[#94A3B8]">0 on order</div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          <div className={cn('font-medium', belowRop ? 'text-[#B91C1C]' : 'text-[#0F172A]')}>
                            {fmtNum(s.rop)}
                          </div>
                          <div className="text-[11px] text-[#64748B]">SS {fmtNum(s.safety_stock)}</div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          <span
                            className={cn(
                              'font-semibold',
                              s.days_of_cover < 45
                                ? 'text-[#B91C1C]'
                                : s.days_of_cover < 70
                                ? 'text-[#B45309]'
                                : 'text-[#1F7A63]',
                            )}
                          >
                            {fmtNum1(s.days_of_cover)}d
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#0F172A] whitespace-nowrap">
                          {fmtUSD(s.inventory_value_usd)}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                          <div className={cn('font-medium', nearExp ? 'text-[#B91C1C]' : 'text-[#475569]')}>
                            {s.nearest_expiry_days !== null ? `${s.nearest_expiry_days}d` : '—'}
                          </div>
                          <div className="text-[11px] text-[#94A3B8]">
                            {fmtDate(s.nearest_expiry_date)}
                          </div>
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <Badge variant={statusVariant(s.health_status)} dot>
                            {s.health_status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* SKU Detail Slide-Over Drawer */}
      <Drawer
        open={Boolean(selectedSkuId)}
        onClose={closeDrawer}
        widthClassName="max-w-2xl"
        title={
          detail ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-xs font-medium text-[#0C3B66] bg-[#EEF4F9] border border-[#CFE0EE] px-2 py-0.5 rounded">
                {detail.sku.sku_id}
              </span>
              <span>{detail.sku.product_name}</span>
            </div>
          ) : (
            `Loading ${selectedSkuId ?? ''}…`
          )
        }
        subtitle={
          detail
            ? `${detail.sku.generic_name} · ${detail.sku.strength} ${detail.sku.dosage_form} · ${detail.sku.therapeutic_class}`
            : undefined
        }
        footer={
          detail ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<TrendingUp className="h-3.5 w-3.5" />}
                onClick={() => {
                  closeDrawer();
                  navigate(`/forecasting?sku=${encodeURIComponent(detail.sku.sku_id)}`);
                }}
              >
                Forecast Explorer
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={<ClipboardCheck className="h-3.5 w-3.5" />}
                onClick={() => {
                  closeDrawer();
                  navigate(`/replenishment?sku=${encodeURIComponent(detail.sku.sku_id)}`);
                }}
              >
                Open in PO Workbench
              </Button>
            </>
          ) : null
        }
      >
        {detailLoading || !detail ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
            <Skeleton className="h-44" />
            <Skeleton className="h-36" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Classification badges */}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariant(detail.sku.health_status)} dot>
                {detail.sku.health_status}
              </Badge>
              <Badge variant={statusVariant(detail.sku.abc_ved_category)}>
                {detail.sku.abc_class}{detail.sku.ved_class} · {detail.sku.abc_ved_category} ({detail.replenishment.csl_target_pct}% CSL)
              </Badge>
              <Badge variant="outline">
                {detail.sku.demand_profile} (ADI {detail.sku.adi.toFixed(2)}, CV² {detail.sku.cv2.toFixed(2)})
              </Badge>
              {detail.replenishment.vital_override_applied ? (
                <Badge variant="critical">
                  <ShieldAlert className="h-3 w-3" /> Vital Override Active
                </Badge>
              ) : null}
            </div>

            {/* Key Position Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3">
                <div className="text-[11px] text-[#64748B]">On-Hand / Position</div>
                <div className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
                  {fmtNum(detail.sku.on_hand_qty)}
                </div>
                <div className="text-[11px] text-[#64748B] tabular-nums">
                  Pos: {fmtNum(detail.sku.inventory_position)} (+{fmtNum(detail.sku.on_order_qty)})
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3">
                <div className="text-[11px] text-[#64748B]">ROP / Safety Stock</div>
                <div className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
                  {fmtNum(detail.sku.rop)}
                </div>
                <div className="text-[11px] text-[#64748B] tabular-nums">
                  SS: {fmtNum(detail.sku.safety_stock)} · EOQ: {fmtNum(detail.sku.eoq)}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3">
                <div className="text-[11px] text-[#64748B]">Demand &amp; Cover</div>
                <div className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
                  {fmtNum1(detail.sku.days_of_cover)}d
                </div>
                <div className="text-[11px] text-[#64748B] tabular-nums">
                  d̄ = {fmtNum1(detail.sku.avg_daily_demand)}/d · σd = {fmtNum1(detail.sku.demand_std)}
                </div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3">
                <div className="text-[11px] text-[#64748B]">Pricing &amp; Value</div>
                <div className="mt-1 text-base font-semibold text-[#0F172A] tabular-nums">
                  {fmtUSD(detail.sku.inventory_value_usd)}
                </div>
                <div className="text-[11px] text-[#64748B] tabular-nums">
                  Cost {fmtUSD2(detail.sku.unit_cost_usd)} → Sell {fmtUSD2(detail.sku.sell_price_usd)}
                </div>
              </div>
            </div>

            {/* 30-day Demand Sparkline */}
            <div className="rounded-lg border border-[#E2E8F0] p-4">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h4 className="font-display text-xs font-semibold text-[#0F172A]">Recent 30-Day Daily Demand</h4>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    Winning Forecast Model: <span className="font-semibold text-[#0C3B66]">{detail.forecast_summary.winning_model}</span> · RMSSE {detail.forecast_summary.rmsse.toFixed(2)} · MASE {detail.forecast_summary.mase.toFixed(2)}
                  </p>
                </div>
              </div>
              <div className="h-40 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={detail.recent_demand_30d} margin={{ top: 4, right: 6, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(v: string) => v.slice(5)}
                      tick={{ fontSize: 10, fill: '#64748B' }}
                      tickLine={false}
                      interval={5}
                    />
                    <YAxis tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '11px',
                      }}
                      formatter={(val: number) => [`${fmtNum(val)} units`, 'Daily Demand']}
                    />
                    <Area
                      type="monotone"
                      dataKey="demand"
                      stroke="#2F8F7F"
                      strokeWidth={2}
                      fill="#EDF7F5"
                      fillOpacity={0.8}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Active FEFO Batches */}
            <div className="rounded-lg border border-[#E2E8F0] overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F6F8FA] flex items-center justify-between">
                <h4 className="font-display text-xs font-semibold text-[#0F172A]">
                  Active Batch / Lot Register ({detail.lots.length} FEFO lots)
                </h4>
                <span className="text-[11px] text-[#64748B]">Ordered by First-Expiry, First-Out</span>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-medium text-[#64748B] bg-white">
                    <th className="py-2 px-4">Lot ID</th>
                    <th className="py-2 px-3 text-right">Qty</th>
                    <th className="py-2 px-3 text-right">Expiry / RSL</th>
                    <th className="py-2 px-3 text-right">Exposure</th>
                    <th className="py-2 px-4 text-right">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {detail.lots.map((lot) => (
                    <tr key={lot.lot_id}>
                      <td className="py-2.5 px-4 font-mono text-[11px] font-medium text-[#0F172A]">
                        #{lot.fefo_priority} {lot.lot_id}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{fmtNum(lot.available_qty)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        <div>{fmtDate(lot.expiration_date)}</div>
                        <div className="text-[11px] text-[#64748B]">{lot.remaining_shelf_life_days}d RSL</div>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                        {fmtUSD(lot.financial_exposure_usd)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <Badge variant={statusVariant(lot.risk_level)}>{lot.risk_level}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Supplier & Replenishment Snapshot */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Primary Supplier</span>
                <span className="font-medium text-[#0F172A]">{detail.sku.supplier}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Corridor Lead Time</span>
                <span className="font-medium text-[#0F172A] tabular-nums">
                  L̄ = {detail.sku.lead_time_mean.toFixed(1)}d · σL = {detail.sku.lead_time_std.toFixed(1)}d
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Recommended Order Qty</span>
                <span className="font-semibold text-[#0C3B66] tabular-nums">
                  {fmtNum(detail.replenishment.recommended_qty)} units ({fmtUSD(detail.replenishment.estimated_cost_usd)})
                </span>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
