import { useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui';
import { cn, fmtNum1, fmtUSDCompact } from '@/lib/utils';
import type { ApprovalStatus, ReplenishmentItem } from '@/types/pharmaflow';

interface ProcurementOverviewStripProps {
  items: ReplenishmentItem[];
  activeStatusFilter: string;
  onSelectStatusFilter: (status: string) => void;
}

const STATUS_SEGMENTS: {
  key: ApprovalStatus;
  label: string;
  barClass: string;
  dotClass: string;
}[] = [
  { key: 'Approved', label: 'Approved', barClass: 'bg-[#0C3B66] text-white', dotClass: 'bg-[#0C3B66]' },
  { key: 'Pending', label: 'Pending', barClass: 'bg-[#2F8F7F] text-white', dotClass: 'bg-[#2F8F7F]' },
  { key: 'Modified', label: 'Modified', barClass: 'bg-[#D97706] text-white', dotClass: 'bg-[#D97706]' },
  { key: 'Deferred', label: 'Deferred', barClass: 'bg-[#94A3B8] text-white', dotClass: 'bg-[#94A3B8]' },
];

export function ProcurementOverviewStrip({
  items,
  activeStatusFilter,
  onSelectStatusFilter,
}: ProcurementOverviewStripProps) {
  const statusCounts = useMemo(() => {
    const counts: Record<ApprovalStatus, number> = {
      Approved: 0,
      Pending: 0,
      Modified: 0,
      Deferred: 0,
    };
    items.forEach((i) => {
      if (i.approval_status in counts) counts[i.approval_status] += 1;
    });
    return counts;
  }, [items]);

  const topSuppliers = useMemo(() => {
    const map = new Map<string, { spend: number; skuCount: number; ltSum: number }>();
    items.forEach((i) => {
      if (i.recommended_qty <= 0) return;
      const prev = map.get(i.supplier) ?? { spend: 0, skuCount: 0, ltSum: 0 };
      prev.spend += i.estimated_cost_usd;
      prev.skuCount += 1;
      prev.ltSum += i.lead_time_mean;
      map.set(i.supplier, prev);
    });
    const arr = Array.from(map.entries())
      .map(([name, v]) => ({
        name,
        spend: v.spend,
        skuCount: v.skuCount,
        avgLt: v.ltSum / Math.max(1, v.skuCount),
      }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 4);
    const maxSpend = Math.max(1, ...arr.map((s) => s.spend));
    return arr.map((s) => ({ ...s, pct: (s.spend / maxSpend) * 100 }));
  }, [items]);

  const totalItems = Math.max(1, items.length);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Segmented Order Status Overview */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle>Order Approval Status Overview</CardTitle>
          <CardDescription>Click any status segment to filter the procurement workbench below</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex h-9 w-full overflow-hidden rounded-md border border-[#E2E8F0] bg-[#F6F8FA]">
            {STATUS_SEGMENTS.map((seg) => {
              const count = statusCounts[seg.key];
              if (count === 0) return null;
              const widthPct = (count / totalItems) * 100;
              const isActive = activeStatusFilter === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => onSelectStatusFilter(isActive ? 'all' : seg.key)}
                  style={{ width: `${widthPct}%` }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 px-2 text-xs font-semibold tabular-nums transition-opacity hover:opacity-90',
                    seg.barClass,
                    activeStatusFilter !== 'all' && !isActive && 'opacity-40',
                  )}
                  title={`${seg.label}: ${count} SKUs`}
                >
                  <span>{count}</span>
                  {widthPct >= 17 ? <span className="font-normal text-[11px] opacity-90">{seg.label}</span> : null}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {STATUS_SEGMENTS.map((seg) => {
              const count = statusCounts[seg.key];
              const isActive = activeStatusFilter === seg.key;
              return (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => onSelectStatusFilter(isActive ? 'all' : seg.key)}
                  className={cn(
                    'flex items-center justify-between rounded-md border px-2.5 py-1.5 transition-colors tabular-nums',
                    isActive
                      ? 'border-[#0C3B66] bg-[#EEF4F9] text-[#0C3B66]'
                      : 'border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F6F8FA]',
                  )}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <span className={cn('h-2 w-2 rounded-full', seg.dotClass)} />
                    {seg.label}
                  </span>
                  <span className="font-semibold text-[#0F172A]">{count}</span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Top Suppliers by Spend & Lead Time */}
      <Card className="lg:col-span-6">
        <CardHeader>
          <CardTitle>Top Suppliers by Active PO Spend</CardTitle>
          <CardDescription>Recommended procurement allocation & average Berbera–Hargeisa corridor lead time</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {topSuppliers.length === 0 ? (
            <p className="text-xs text-[#64748B]">No active recommended orders at this time.</p>
          ) : (
            topSuppliers.map((sup) => (
              <div key={sup.name} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2 w-2 rounded-sm bg-[#2F8F7F] shrink-0" />
                    <span className="font-medium text-[#0F172A] truncate">{sup.name}</span>
                    <span className="text-[11px] text-[#64748B] shrink-0 tabular-nums">
                      ({sup.skuCount} SKUs · L̄ {fmtNum1(sup.avgLt)}d)
                    </span>
                  </div>
                  <span className="font-semibold text-[#0C3B66] tabular-nums shrink-0">
                    {fmtUSDCompact(sup.spend)}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E2E8F0]/75 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0C3B66] transition-all"
                    style={{ width: `${Math.max(8, sup.pct)}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
