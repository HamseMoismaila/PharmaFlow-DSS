import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Calculator,
  Check,
  CheckCheck,
  ClipboardEdit,
  Clock,
  DollarSign,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  KpiCard,
  KpiRowSkeleton,
  Select,
  SyntheticBanner,
  TableSkeleton,
  statusVariant,
  useToast,
} from '@/components/ui';
import { GlassBoxDrawer, type DrawerMode } from '@/components/replenishment/GlassBoxDrawer';
import { ProcurementOverviewStrip } from '@/components/replenishment/ProcurementOverviewStrip';
import { exportItemsToCSV, exportItemsToExcel } from '@/components/replenishment/exportUtils';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { cn, downloadText, fmtNum, fmtNum1, fmtNum2, fmtUSD, fmtUSD2 } from '@/lib/utils';
import type { ReplenishmentItem, ReplenishmentPatch } from '@/types/pharmaflow';

type SortKey =
  | 'sku_id'
  | 'abc_ved_category'
  | 'on_hand_qty'
  | 'on_order_qty'
  | 'inventory_position'
  | 'avg_daily_demand'
  | 'lead_time_mean'
  | 'demand_std'
  | 'safety_stock'
  | 'rop'
  | 'recommended_qty'
  | 'estimated_cost_usd'
  | 'approval_status';

type SortDir = 'asc' | 'desc';

function shortCategoryLabel(item: ReplenishmentItem) {
  const c = item.abc_ved_category;
  if (c.includes('III')) return `Cat III · ${item.csl_target_pct}%`;
  if (c.includes('II')) return `Cat II · ${item.csl_target_pct}%`;
  return `Cat I · ${item.csl_target_pct}%`;
}

export default function ReplenishmentWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();

  const { data, loading, setData } = useApi(() => api.replenishment(), []);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [reorderOnly, setReorderOnly] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('estimated_cost_usd');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // Selection, inline editing, drawer state
  const [selectedSkus, setSelectedSkus] = useState<Set<string>>(new Set());
  const [draftQtys, setDraftQtys] = useState<Record<string, string>>({});
  const [drawerSkuId, setDrawerSkuId] = useState<string | null>(searchParams.get('sku'));
  const [drawerMode, setDrawerMode] = useState<DrawerMode>('glassbox');
  const [busySku, setBusySku] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  const items = data?.items ?? [];

  // Open drawer if ?sku= param matches an item
  useEffect(() => {
    const paramSku = searchParams.get('sku');
    if (paramSku && items.some((i) => i.sku_id === paramSku)) {
      setDrawerSkuId(paramSku);
    }
  }, [searchParams, items]);

  const activeDrawerItem = useMemo(
    () => (drawerSkuId ? items.find((i) => i.sku_id === drawerSkuId) ?? null : null),
    [drawerSkuId, items],
  );

  const suppliers = useMemo(
    () => Array.from(new Set(items.map((i) => i.supplier))).sort(),
    [items],
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (reorderOnly && !item.needs_reorder && item.recommended_qty <= 0) return false;
      if (categoryFilter !== 'all') {
        const cat = item.abc_ved_category;
        if (categoryFilter === 'I' && !(cat.includes('I') && !cat.includes('II'))) return false;
        if (categoryFilter === 'II' && !(cat.includes('II') && !cat.includes('III'))) return false;
        if (categoryFilter === 'III' && !cat.includes('III')) return false;
      }
      if (statusFilter !== 'all' && item.approval_status !== statusFilter) return false;
      if (q) {
        const hay = `${item.sku_id} ${item.product_name} ${item.therapeutic_class} ${item.supplier} ${item.abc_ved_category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av ?? '').localeCompare(String(bv ?? ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [items, search, categoryFilter, statusFilter, reorderOnly, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'sku_id' || key === 'abc_ved_category' ? 'asc' : 'desc');
    }
  };

  const applyPatch = async (skuId: string, patch: ReplenishmentPatch, toastTitle: string) => {
    setBusySku(skuId);
    try {
      const res = await api.patchReplenishment(skuId, patch);
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          summary: res.data.summary,
          items: prev.items.map((row) => (row.sku_id === skuId ? res.data.item : row)),
        };
      });
      setDraftQtys((prev) => {
        const next = { ...prev };
        delete next[skuId];
        return next;
      });
      toast({
        title: toastTitle,
        description: `${res.data.item.product_name} · ${fmtNum(res.data.item.recommended_qty)} units (${fmtUSD2(res.data.item.estimated_cost_usd)})`,
        tone: 'success',
      });
    } catch (e) {
      toast({
        title: 'Update failed',
        description: e instanceof Error ? e.message : 'Unable to save replenishment override',
        tone: 'error',
      });
    } finally {
      setBusySku(null);
    }
  };

  const commitInlineQty = async (item: ReplenishmentItem) => {
    const raw = draftQtys[item.sku_id];
    if (raw === undefined) return;
    const parsed = Math.max(0, Math.round(Number(raw)));
    if (!Number.isFinite(parsed) || parsed === item.recommended_qty) {
      setDraftQtys((prev) => {
        const next = { ...prev };
        delete next[item.sku_id];
        return next;
      });
      return;
    }
    await applyPatch(
      item.sku_id,
      { recommended_qty: parsed, approval_status: 'Modified' },
      `Updated order qty for ${item.sku_id}`,
    );
  };

  const handleBulkAction = async (action: 'approve_all' | 'reset_all') => {
    setBulkBusy(true);
    try {
      const targetIds = selectedSkus.size > 0 ? Array.from(selectedSkus) : undefined;
      const res = await api.bulkReplenishment({ action, sku_ids: targetIds });
      setData((prev) =>
        prev
          ? {
              ...prev,
              summary: res.data.summary,
              items: res.data.items,
            }
          : prev,
      );
      setDraftQtys({});
      toast({
        title:
          action === 'approve_all'
            ? targetIds
              ? `Approved ${targetIds.length} selected POs`
              : 'Approved all pending replenishment orders'
            : targetIds
            ? `Reset ${targetIds.length} selected SKUs to system Q*`
            : 'Reset all SKUs to Glass-Box system recommendations',
        description: `Approved PO total: ${fmtUSD(res.data.summary.approved_order_value_usd)} across ${res.data.summary.approved_count} SKUs`,
        tone: action === 'approve_all' ? 'success' : 'info',
      });
    } catch (e) {
      toast({
        title: 'Bulk action failed',
        description: e instanceof Error ? e.message : 'Could not apply bulk update',
        tone: 'error',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const getExportScope = () => {
    if (selectedSkus.size > 0) {
      return {
        label: `${selectedSkus.size} selected SKU(s)`,
        rows: items.filter((i) => selectedSkus.has(i.sku_id)),
        useApiStatus: null as null | 'Approved' | 'all',
      };
    }
    const approvedRows = items.filter((i) => i.approval_status === 'Approved' && i.recommended_qty > 0);
    if (approvedRows.length > 0) {
      return {
        label: `${approvedRows.length} Approved PO(s)`,
        rows: approvedRows,
        useApiStatus: 'Approved' as const,
      };
    }
    const activeRows = items.filter((i) => i.recommended_qty > 0);
    return {
      label: `${activeRows.length} Active Recommended PO(s)`,
      rows: activeRows.length ? activeRows : items,
      useApiStatus: 'all' as const,
    };
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const scope = getExportScope();
      const stamp = new Date().toISOString().slice(0, 10);
      if (scope.useApiStatus) {
        const res = await api.exportReplenishmentCSV(scope.useApiStatus);
        downloadText(`pharmaflow-purchase-orders-${stamp}.csv`, res.data, 'text/csv;charset=utf-8');
      } else {
        exportItemsToCSV(scope.rows, `pharmaflow-selected-pos-${stamp}.csv`);
      }
      toast({
        title: 'Purchase Orders exported (CSV)',
        description: `Downloaded ${scope.label} ready for Odoo 16/17 import.`,
        tone: 'success',
      });
    } catch (e) {
      toast({
        title: 'Export failed',
        description: e instanceof Error ? e.message : 'Could not export CSV',
        tone: 'error',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleExportExcel = () => {
    const scope = getExportScope();
    const stamp = new Date().toISOString().slice(0, 10);
    exportItemsToExcel(scope.rows, `pharmaflow-purchase-orders-${stamp}.xls`);
    toast({
      title: 'Excel-compatible workbook exported (.xls)',
      description: `Downloaded ${scope.label} with formatted headers and numeric columns.`,
      tone: 'success',
    });
  };

  const toggleSelectAllVisible = () => {
    const visibleIds = filteredAndSorted.map((i) => i.sku_id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedSkus.has(id));
    if (allSelected) {
      setSelectedSkus((prev) => {
        const next = new Set(prev);
        visibleIds.forEach((id) => next.delete(id));
        return next;
      });
    } else {
      setSelectedSkus((prev) => {
        const next = new Set(prev);
        visibleIds.forEach((id) => next.add(id));
        return next;
      });
    }
  };

  const toggleSelectRow = (skuId: string) => {
    setSelectedSkus((prev) => {
      const next = new Set(prev);
      if (next.has(skuId)) next.delete(skuId);
      else next.add(skuId);
      return next;
    });
  };

  const openDrawer = (skuId: string, mode: DrawerMode) => {
    setDrawerSkuId(skuId);
    setDrawerMode(mode);
    setSearchParams({ sku: skuId }, { replace: true });
  };

  const closeDrawer = () => {
    setDrawerSkuId(null);
    if (searchParams.has('sku')) {
      setSearchParams({}, { replace: true });
    }
  };

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#0C3B66]" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#0C3B66]" />
    );
  };

  const summary = data?.summary;
  const allVisibleSelected =
    filteredAndSorted.length > 0 && filteredAndSorted.every((i) => selectedSkus.has(i.sku_id));

  return (
    <div className="space-y-5">
      {/* Header & Human-in-the-Loop Action Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-[20px] font-semibold text-[#0F172A] tracking-[-0.015em]">
              Replenishment & Purchase Order Workbench
            </h1>
            <Badge variant="brand">Module 3 · Glass-Box</Badge>
          </div>
          <p className="text-xs text-[#64748B] mt-1">
            Stochastic Safety Stock, ABC-VED service differentiation, FEFO shelf-life caps, and editable PO approvals
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => void handleBulkAction('reset_all')}
            loading={bulkBusy}
          >
            {selectedSkus.size > 0 ? `Reset (${selectedSkus.size})` : 'Reset All'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<CheckCheck className="h-3.5 w-3.5" />}
            onClick={() => void handleBulkAction('approve_all')}
            loading={bulkBusy}
          >
            {selectedSkus.size > 0 ? `Approve Selected (${selectedSkus.size})` : 'Approve All'}
          </Button>
          <Button
            variant="dark"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={() => void handleExportCSV()}
            loading={exporting}
          >
            Export POs (CSV)
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<FileSpreadsheet className="h-3.5 w-3.5 text-[#2F8F7F]" />}
            onClick={handleExportExcel}
          >
            Excel (.xls)
          </Button>
        </div>
      </div>

      <SyntheticBanner
        dataOrigin={data?.data_origin}
        message="Glass-Box Replenishment Engine · SS = z × √(L̄σd² + d̄²σL²) · ROP = d̄L̄ + SS · FEFO Cap Q* = min(Q_EOQ, max(0, D_RSL − Î_L)) · Berbera–Hargeisa Corridor"
      />

      {/* Executive Procurement KPI Row */}
      {loading && !summary ? (
        <KpiRowSkeleton count={4} />
      ) : summary ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            label="Total Recommended Spend"
            value={fmtUSD(summary.total_order_value_usd)}
            delta={`${summary.reorder_needed_count} SKUs < ROP`}
            deltaType={summary.reorder_needed_count > 12 ? 'negative' : 'neutral'}
            subtitle={`Ordering K = $${data?.parameters.ordering_cost_k ?? 150} · Holding h = ${Math.round((data?.parameters.holding_rate_h ?? 0.2) * 100)}%`}
            icon={<DollarSign className="h-4 w-4" />}
            tone="brand"
          />
          <KpiCard
            label="Approved PO Value"
            value={fmtUSD(summary.approved_order_value_usd)}
            delta={`${summary.approved_count} Approved`}
            deltaType="positive"
            subtitle="Ready for CSV / Excel ERP export"
            icon={<Check className="h-4 w-4" />}
            tone="teal"
          />
          <KpiCard
            label="Pending Approvals"
            value={summary.pending_count}
            delta={summary.modified_count > 0 ? `${summary.modified_count} Modified` : 'Awaiting Review'}
            deltaType={summary.pending_count > 0 ? 'neutral' : 'positive'}
            subtitle="Human-in-the-loop review queue"
            icon={<Clock className="h-4 w-4" />}
            tone="warning"
            onClick={() => setStatusFilter(statusFilter === 'Pending' ? 'all' : 'Pending')}
          />
          <KpiCard
            label="Vital-Item Overrides"
            value={summary.vital_overrides_count}
            delta="Cat I · 99% CSL"
            deltaType={summary.vital_overrides_count > 0 ? 'negative' : 'positive'}
            subtitle="Category I medicines overriding tight RSL cap"
            icon={<ShieldAlert className="h-4 w-4" />}
            tone={summary.vital_overrides_count > 0 ? 'critical' : 'teal'}
            onClick={() => setCategoryFilter(categoryFilter === 'I' ? 'all' : 'I')}
          />
        </div>
      ) : null}

      {/* Procurement Visual Strip: Status Overview Bar + Top Suppliers Spend Bars */}
      {items.length > 0 ? (
        <ProcurementOverviewStrip
          items={items}
          activeStatusFilter={statusFilter}
          onSelectStatusFilter={setStatusFilter}
        />
      ) : null}

      {/* Main Procurement & Replenishment Table */}
      <Card className="overflow-hidden">
        <CardHeader
          action={
            <div className="flex items-center gap-2">
              {selectedSkus.size > 0 ? (
                <Badge variant="brand" className="tabular-nums">
                  {selectedSkus.size} selected
                </Badge>
              ) : null}
              <Badge variant="outline" className="tabular-nums">
                Showing {filteredAndSorted.length} / {items.length} SKUs
              </Badge>
            </div>
          }
        >
          <CardTitle>Interactive Procurement Schedule</CardTitle>
          <CardDescription>
            Edit quantities inline, approve orders, or click any SKU / Math button to inspect its Glass-Box formula audit
          </CardDescription>
        </CardHeader>

        {/* Search & Filter Toolbar */}
        <div className="px-5 py-3.5 border-b border-[#F1F5F9] bg-[#F6F8FA]/80 flex flex-wrap items-center gap-2.5">
          <Input
            containerClassName="flex-1 min-w-[220px]"
            icon={<Search className="h-3.5 w-3.5" />}
            placeholder="Search SKU, medicine name, therapeutic class, or supplier..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            aria-label="Filter by ABC-VED service category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All ABC-VED Categories' },
              { value: 'I', label: 'Category I (99% CSL · z=2.33)' },
              { value: 'II', label: 'Category II (95% CSL · z=1.645)' },
              { value: 'III', label: 'Category III (90% CSL · z=1.28)' },
            ]}
          />
          <Select
            aria-label="Filter by approval status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: 'all', label: 'All Approval Statuses' },
              { value: 'Pending', label: 'Pending' },
              { value: 'Approved', label: 'Approved' },
              { value: 'Modified', label: 'Modified' },
              { value: 'Deferred', label: 'Deferred' },
            ]}
          />
          <button
            type="button"
            onClick={() => setReorderOnly((v) => !v)}
            className={cn(
              'h-9 inline-flex items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors',
              reorderOnly
                ? 'border-[#0C3B66] bg-[#EEF4F9] text-[#0C3B66]'
                : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F6F8FA]',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Reorder needed only
          </button>
        </div>

        {/* Dense Enterprise Data Table */}
        <CardContent className="p-0">
          {loading && !data ? (
            <div className="p-5">
              <TableSkeleton rows={10} />
            </div>
          ) : filteredAndSorted.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title="No replenishment records match your filters"
                description="Reset the search query or ABC-VED / approval filters to inspect all 50 formulations."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setSearch('');
                      setCategoryFilter('all');
                      setStatusFilter('all');
                      setReorderOnly(false);
                    }}
                  >
                    Clear Filters
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F6F8FA] text-[11px] font-medium text-[#64748B] whitespace-nowrap">
                    <th className="py-2.5 pl-4 pr-2 w-8">
                      <input
                        type="checkbox"
                        aria-label="Select all visible rows"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#0C3B66] cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-2.5">
                      <button type="button" onClick={() => toggleSort('sku_id')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        SKU / Medicine <SortIcon col="sku_id" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2">
                      <button type="button" onClick={() => toggleSort('abc_ved_category')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        ABC-VED <SortIcon col="abc_ved_category" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('on_hand_qty')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        On-hand <SortIcon col="on_hand_qty" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('on_order_qty')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        On-order <SortIcon col="on_order_qty" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('inventory_position')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        Inv. pos. <SortIcon col="inventory_position" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('avg_daily_demand')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        d̄ / σd <SortIcon col="avg_daily_demand" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('lead_time_mean')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        L̄ (d) <SortIcon col="lead_time_mean" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('safety_stock')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        SS <SortIcon col="safety_stock" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('rop')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        ROP <SortIcon col="rop" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('recommended_qty')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        Order qty (edit) <SortIcon col="recommended_qty" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2 text-right">
                      <button type="button" onClick={() => toggleSort('estimated_cost_usd')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        Est. cost <SortIcon col="estimated_cost_usd" />
                      </button>
                    </th>
                    <th className="py-2.5 px-2">Supplier & LT</th>
                    <th className="py-2.5 px-2">
                      <button type="button" onClick={() => toggleSort('approval_status')} className="inline-flex items-center gap-1 hover:text-[#0F172A]">
                        Status <SortIcon col="approval_status" />
                      </button>
                    </th>
                    <th className="py-2.5 pl-2 pr-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredAndSorted.map((item) => {
                    const isChecked = selectedSkus.has(item.sku_id);
                    const isDrawerOpen = drawerSkuId === item.sku_id;
                    const draftVal = draftQtys[item.sku_id];
                    const displayQty = draftVal !== undefined ? draftVal : String(item.recommended_qty);
                    const numericDisplayQty = Math.max(0, Math.round(Number(displayQty) || 0));
                    const liveCost =
                      draftVal !== undefined
                        ? numericDisplayQty * item.unit_cost_usd
                        : item.estimated_cost_usd;
                    const isDirty = draftVal !== undefined && numericDisplayQty !== item.recommended_qty;
                    const isOverridden = item.recommended_qty !== item.system_recommended_qty;

                    return (
                      <tr
                        key={item.sku_id}
                        className={cn(
                          'transition-colors',
                          isDrawerOpen
                            ? 'bg-[#EEF4F9]/85'
                            : isChecked
                            ? 'bg-[#EEF4F9]/45'
                            : 'hover:bg-[#F6F8FA]',
                        )}
                      >
                        {/* Row Select */}
                        <td className="py-2.5 pl-4 pr-2 align-middle">
                          <input
                            type="checkbox"
                            aria-label={`Select ${item.sku_id}`}
                            checked={isChecked}
                            onChange={() => toggleSelectRow(item.sku_id)}
                            className="h-3.5 w-3.5 rounded border-[#CBD5E1] accent-[#0C3B66] cursor-pointer"
                          />
                        </td>

                        {/* SKU & Product Name */}
                        <td className="py-2.5 px-2.5 min-w-[205px]">
                          <button
                            type="button"
                            onClick={() => openDrawer(item.sku_id, 'glassbox')}
                            className="text-left group block w-full"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11px] font-semibold text-[#0C3B66] group-hover:underline">
                                {item.sku_id}
                              </span>
                              {item.vital_override_applied ? (
                                <span
                                  title="Category I Vital-Item Override triggered"
                                  className="inline-flex items-center gap-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] px-1 py-0 text-[9px] font-semibold text-[#B45309]"
                                >
                                  <ShieldAlert className="h-2.5 w-2.5" />
                                  Vital Override
                                </span>
                              ) : null}
                            </div>
                            <div className="font-medium text-[#0F172A] group-hover:text-[#0C3B66] transition-colors line-clamp-1">
                              {item.product_name}
                            </div>
                            <div className="text-[10px] text-[#64748B] truncate max-w-[195px]">
                              {item.therapeutic_class}
                            </div>
                          </button>
                        </td>

                        {/* ABC-VED Category */}
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <Badge variant={statusVariant(item.abc_ved_category)}>
                            {shortCategoryLabel(item)}
                          </Badge>
                          <div className="text-[10px] text-[#64748B] mt-0.5 tabular-nums">
                            Cell {item.abc_class}{item.ved_class} · z={item.service_factor_z}
                          </div>
                        </td>

                        {/* On-Hand */}
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#1E293B]">
                          {fmtNum(item.on_hand_qty)}
                        </td>

                        {/* Outstanding Orders */}
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#64748B]">
                          {item.on_order_qty > 0 ? `+${fmtNum(item.on_order_qty)}` : '0'}
                        </td>

                        {/* Inventory Position */}
                        <td className="py-2.5 px-2 text-right tabular-nums">
                          <span
                            className={cn(
                              'font-semibold',
                              item.needs_reorder ? 'text-[#B91C1C]' : 'text-[#0F172A]',
                            )}
                          >
                            {fmtNum(item.inventory_position)}
                          </span>
                        </td>

                        {/* Avg Daily Demand & Sigma_d */}
                        <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                          <div className="font-medium text-[#0F172A]">{fmtNum1(item.avg_daily_demand)}</div>
                          <div className="text-[10px] text-[#64748B]">σd {fmtNum2(item.demand_std)}</div>
                        </td>

                        {/* Avg Lead Time */}
                        <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                          <div className="font-medium text-[#0F172A]">{fmtNum1(item.lead_time_mean)}d</div>
                          <div className="text-[10px] text-[#64748B]">±{fmtNum1(item.lead_time_std)}d</div>
                        </td>

                        {/* Safety Stock */}
                        <td className="py-2.5 px-2 text-right tabular-nums font-medium text-[#0C3B66]">
                          {fmtNum(item.safety_stock)}
                        </td>

                        {/* ROP */}
                        <td className="py-2.5 px-2 text-right tabular-nums font-semibold text-[#0F172A]">
                          {fmtNum(item.rop)}
                        </td>

                        {/* Inline Editable Recommended Order Qty */}
                        <td className="py-2.5 px-2 text-right">
                          <div className="inline-flex items-center justify-end gap-1">
                            <input
                              type="number"
                              min={0}
                              step={10}
                              aria-label={`Recommended order quantity for ${item.sku_id}`}
                              value={displayQty}
                              disabled={busySku === item.sku_id}
                              onChange={(e) =>
                                setDraftQtys((prev) => ({ ...prev, [item.sku_id]: e.target.value }))
                              }
                              onBlur={() => void commitInlineQty(item)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.currentTarget.blur();
                                } else if (e.key === 'Escape') {
                                  setDraftQtys((prev) => {
                                    const next = { ...prev };
                                    delete next[item.sku_id];
                                    return next;
                                  });
                                }
                              }}
                              className={cn(
                                'h-7 w-20 rounded-md border px-2 text-right text-xs font-semibold tabular-nums transition-colors',
                                'focus:outline-none focus:border-[#0C3B66] focus:ring-2 focus:ring-[#0C3B66]/20',
                                isDirty
                                  ? 'border-[#D97706] bg-[#FFFBEB] text-[#92400E]'
                                  : isOverridden
                                  ? 'border-[#FDE68A] bg-[#FFFBEB]/60 text-[#0F172A]'
                                  : 'border-[#CBD5E1] bg-white text-[#0C3B66]',
                              )}
                            />
                          </div>
                          {isOverridden ? (
                            <div className="text-[10px] text-[#B45309] tabular-nums mt-0.5">
                              Sys Q*: {fmtNum(item.system_recommended_qty)}
                            </div>
                          ) : null}
                        </td>

                        {/* Estimated Procurement Cost */}
                        <td className="py-2.5 px-2 text-right tabular-nums whitespace-nowrap">
                          <span className="font-semibold text-[#0C3B66]">{fmtUSD(liveCost)}</span>
                          <div className="text-[10px] text-[#64748B]">{fmtUSD2(item.unit_cost_usd)}/u</div>
                        </td>

                        {/* Supplier & Lead Time */}
                        <td className="py-2.5 px-2 min-w-[140px]">
                          <div className="text-[#0F172A] font-medium truncate max-w-[145px]" title={item.supplier}>
                            {item.supplier}
                          </div>
                          <div className="text-[10px] text-[#64748B] tabular-nums">
                            {fmtNum1(item.lead_time_mean)}d corridor
                          </div>
                        </td>

                        {/* Approval Status */}
                        <td className="py-2.5 px-2 whitespace-nowrap">
                          <Badge variant={statusVariant(item.approval_status)} dot>
                            {item.approval_status}
                          </Badge>
                        </td>

                        {/* Row Actions */}
                        <td className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Open Glass-Box Formula Explanation"
                              onClick={() => openDrawer(item.sku_id, 'glassbox')}
                              className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#0C3B66] hover:bg-[#EEF4F9] hover:border-[#CFE0EE] transition-colors"
                            >
                              <Calculator className="h-3 w-3" />
                              Math
                            </button>
                            <button
                              type="button"
                              title="Edit PO Details (Supplier, Arrival, Notes)"
                              onClick={() => openDrawer(item.sku_id, 'po-edit')}
                              className="rounded-md border border-[#E2E8F0] bg-white p-1.5 text-[#475569] hover:bg-[#F6F8FA] hover:text-[#0F172A] transition-colors"
                            >
                              <ClipboardEdit className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={item.approval_status === 'Approved' ? 'Already Approved' : 'Approve PO'}
                              disabled={busySku === item.sku_id || item.approval_status === 'Approved'}
                              onClick={() =>
                                void applyPatch(
                                  item.sku_id,
                                  { approval_status: 'Approved' },
                                  `Approved PO for ${item.sku_id}`,
                                )
                              }
                              className={cn(
                                'rounded-md border p-1.5 transition-colors',
                                item.approval_status === 'Approved'
                                  ? 'border-[#CBE9E2] bg-[#EDF7F5] text-[#1F7A63] cursor-default'
                                  : 'border-[#0C3B66] bg-[#0C3B66] text-white hover:bg-[#082B4B]',
                              )}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Glass-Box Transparent Formula & Human-in-the-Loop PO Drawer */}
      <GlassBoxDrawer
        item={activeDrawerItem}
        mode={drawerMode}
        onModeChange={setDrawerMode}
        onClose={closeDrawer}
        onSavePatch={applyPatch}
        orderingCostK={data?.parameters.ordering_cost_k ?? 150}
        holdingRateH={data?.parameters.holding_rate_h ?? 0.2}
        suppliers={suppliers}
        saving={busySku !== null}
      />
    </div>
  );
}
