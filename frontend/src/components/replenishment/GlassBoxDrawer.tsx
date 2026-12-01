import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ClipboardEdit,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  Badge,
  Button,
  Drawer,
  Input,
  Select,
  Tabs,
  statusVariant,
} from '@/components/ui';
import { cn, fmtNum, fmtNum1, fmtNum2, fmtUSD2 } from '@/lib/utils';
import type { ApprovalStatus, ReplenishmentItem, ReplenishmentPatch } from '@/types/pharmaflow';

export type DrawerMode = 'glassbox' | 'po-edit';

interface GlassBoxDrawerProps {
  item: ReplenishmentItem | null;
  mode: DrawerMode;
  onModeChange: (mode: DrawerMode) => void;
  onClose: () => void;
  onSavePatch: (skuId: string, patch: ReplenishmentPatch, toastTitle: string) => Promise<void>;
  orderingCostK: number;
  holdingRateH: number;
  suppliers: string[];
  saving: boolean;
}

export function GlassBoxDrawer({
  item,
  mode,
  onModeChange,
  onClose,
  onSavePatch,
  orderingCostK,
  holdingRateH,
  suppliers,
  saving,
}: GlassBoxDrawerProps) {
  const [qty, setQty] = useState<string>('0');
  const [status, setStatus] = useState<ApprovalStatus>('Pending');
  const [supplier, setSupplier] = useState<string>('');
  const [expectedArrival, setExpectedArrival] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (!item) return;
    setQty(String(item.recommended_qty));
    setStatus(item.approval_status);
    setSupplier(item.supplier);
    setExpectedArrival(item.expected_arrival_date ?? '');
    setOverrideReason(item.override_reason ?? '');
    setNotes(item.notes ?? '');
  }, [item]);

  if (!item) {
    return (
      <Drawer open={false} onClose={onClose} title="">
        <div />
      </Drawer>
    );
  }

  const totalVar = Math.max(0.01, item.demand_variance_term + item.lead_time_variance_term);
  const combinedSigma = Math.sqrt(totalVar);
  const ltShare = Math.min(100, Math.max(0, item.lead_time_variance_share_pct));
  const demShare = Math.min(100, Math.max(0, item.demand_variance_share_pct));
  const parsedQty = Math.max(0, Math.round(Number(qty) || 0));
  const previewCost = parsedQty * item.unit_cost_usd;
  const isModifiedFromSystem = parsedQty !== item.system_recommended_qty;

  const supplierOptions = Array.from(new Set([item.supplier, ...suppliers])).filter(Boolean);

  const handleSave = async () => {
    await onSavePatch(
      item.sku_id,
      {
        recommended_qty: parsedQty,
        approval_status: status,
        supplier,
        expected_arrival_date: expectedArrival || undefined,
        override_reason: overrideReason.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      `Updated PO details for ${item.sku_id}`,
    );
  };

  const handleApprove = async () => {
    await onSavePatch(
      item.sku_id,
      {
        recommended_qty: parsedQty,
        approval_status: 'Approved',
        supplier,
        expected_arrival_date: expectedArrival || undefined,
        override_reason: overrideReason.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      `Approved PO for ${item.sku_id} (${fmtNum(parsedQty)} units)`,
    );
  };

  const handleReset = async () => {
    await onSavePatch(
      item.sku_id,
      { reset_to_system: true },
      `Reset ${item.sku_id} to system recommendation (${fmtNum(item.system_recommended_qty)} units)`,
    );
  };

  return (
    <Drawer
      open={Boolean(item)}
      onClose={onClose}
      widthClassName="max-w-2xl"
      title={
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[#0C3B66] text-white">
            {item.sku_id}
          </span>
          <span className="truncate">{item.product_name}</span>
        </div>
      }
      subtitle={
        <div className="flex flex-wrap items-center gap-2 mt-1">
          <Badge variant={statusVariant(item.abc_ved_category)}>
            {item.abc_ved_category} ({item.abc_class}{item.ved_class} · {item.csl_target_pct}% CSL · z = {item.service_factor_z})
          </Badge>
          <Badge variant={statusVariant(item.approval_status)} dot>
            {item.approval_status}
          </Badge>
          <span className="text-[11px] text-[#64748B]">{item.therapeutic_class}</span>
        </div>
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => void handleReset()}
            loading={saving}
          >
            Reset to System ({fmtNum(item.system_recommended_qty)})
          </Button>
          <div className="flex items-center gap-2">
            {mode === 'glassbox' ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<ClipboardEdit className="h-3.5 w-3.5" />}
                onClick={() => onModeChange('po-edit')}
              >
                Edit PO Details
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon={<Save className="h-3.5 w-3.5" />}
                onClick={() => void handleSave()}
                loading={saving}
              >
                Save Changes
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
              onClick={() => void handleApprove()}
              loading={saving}
            >
              Approve PO ({fmtUSD2(previewCost)})
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Mode Switcher */}
        <Tabs<DrawerMode>
          value={mode}
          onChange={onModeChange}
          className="w-full grid grid-cols-2"
          items={[
            {
              value: 'glassbox',
              label: 'Glass-Box Formula Audit',
              icon: <Calculator className="h-3.5 w-3.5" />,
            },
            {
              value: 'po-edit',
              label: 'Human-in-the-Loop PO Editor',
              icon: <ClipboardEdit className="h-3.5 w-3.5" />,
            },
          ]}
        />

        {mode === 'glassbox' ? (
          <div className="space-y-4">
            {/* Vital-Item Override Status Banner */}
            {item.vital_override_applied ? (
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3.5 flex items-start gap-3">
                <ShieldAlert className="h-5 w-5 text-[#B45309] shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-semibold text-[#92400E]">
                    Vital-Item Override Rule Triggered (Category I Clinical Protection)
                  </p>
                  <p className="text-[#78350F] mt-0.5">
                    {item.vital_override_reason ??
                      'Category I essential medicine overrode the tight FEFO remaining-shelf-life cap to preserve 99% cycle service level and prevent a clinical stockout.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[#D4EEEA] bg-[#EDF7F5]/75 p-3 flex items-center justify-between gap-2 text-xs text-[#0F172A]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#2F8F7F] shrink-0" />
                  <span>
                    <strong className="text-[#0C3B66]">Vital-Item Override:</strong> Not triggered — standard FEFO shelf-life cap & EOQ policy applied cleanly.
                  </span>
                </div>
                <Badge variant="success" className="text-[10px]">
                  FEFO Compliant
                </Badge>
              </div>
            )}

            {/* Exact Equations Reference Block */}
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0F172A]">
                  Governing stochastic equations
                </span>
                <span className="text-[11px] text-[#64748B] tabular-nums">
                  K = ${orderingCostK} · h = {(holdingRateH * 100).toFixed(0)}%
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-xs">
                <div className="rounded-md bg-white border border-[#E2E8F0] px-3 py-2 text-[#0C3B66] font-semibold">
                  SS = z × √(L̄ × σd² + d̄² × σL²)
                </div>
                <div className="rounded-md bg-white border border-[#E2E8F0] px-3 py-2 text-[#0C3B66] font-semibold">
                  ROP = d̄ × L̄ + SS
                </div>
                <div className="rounded-md bg-white border border-[#E2E8F0] px-3 py-2 text-[#1E293B]">
                  Q_EOQ = √(2 × D_ann × K / (h × c_u))
                </div>
                <div className="rounded-md bg-white border border-[#E2E8F0] px-3 py-2 text-[#1E293B]">
                  Q* = min(Q_EOQ, max(0, D_RSL − Î_L))
                </div>
              </div>
            </div>

            {/* Visual Safety Stock Variance Attribution Bar */}
            <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold text-[#0F172A]">
                    Safety Stock Variance Decomposition
                  </h4>
                  <p className="text-[11px] text-[#64748B]">
                    Share of total lead-time-demand variance driven by maritime corridor volatility vs. daily demand fluctuation
                  </p>
                </div>
                <span className="text-sm font-semibold text-[#0C3B66] tabular-nums shrink-0">
                  SS = {fmtNum(item.safety_stock)} units
                </span>
              </div>

              <div className="h-4 w-full rounded-md bg-[#F1F5F9] overflow-hidden flex border border-[#E2E8F0]">
                <div
                  className="h-full bg-[#0C3B66] transition-all flex items-center justify-center text-[10px] font-semibold text-white tabular-nums"
                  style={{ width: `${ltShare}%` }}
                  title={`Lead-Time Volatility: ${fmtNum1(ltShare)}%`}
                >
                  {ltShare >= 18 ? `${fmtNum1(ltShare)}%` : ''}
                </div>
                <div
                  className="h-full bg-[#2F8F7F] transition-all flex items-center justify-center text-[10px] font-semibold text-white tabular-nums"
                  style={{ width: `${demShare}%` }}
                  title={`Demand Variability: ${fmtNum1(demShare)}%`}
                >
                  {demShare >= 18 ? `${fmtNum1(demShare)}%` : ''}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="rounded-md border border-[#E2E8F0] bg-[#F6F8FA] px-3 py-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#475569]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#0C3B66] shrink-0" />
                    Lead-Time Volatility (d̄² × σL²)
                  </span>
                  <span className="font-semibold text-[#0C3B66]">{fmtNum1(ltShare)}%</span>
                </div>
                <div className="rounded-md border border-[#E2E8F0] bg-[#F6F8FA] px-3 py-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[#475569]">
                    <span className="h-2.5 w-2.5 rounded-sm bg-[#2F8F7F] shrink-0" />
                    Demand Variability (L̄ × σd²)
                  </span>
                  <span className="font-semibold text-[#237A6B]">{fmtNum1(demShare)}%</span>
                </div>
              </div>
            </div>

            {/* Step-by-Step Substituted Numbers Walkthrough */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-[#0F172A]">
                Step-by-step substituted calculation for {item.sku_id}
              </h4>

              {/* Step 1: Lead-Time Demand */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    1. Expected Demand During Lead Time (d̄ × L̄)
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#0C3B66] tabular-nums">
                    {fmtNum(item.demand_during_lead_time)} units
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-[11px] text-[#475569] bg-[#F6F8FA] rounded-md px-2.5 py-1.5 tabular-nums">
                  d̄ × L̄ = {fmtNum2(item.avg_daily_demand)} units/day × {fmtNum1(item.lead_time_mean)} days ={' '}
                  <strong className="text-[#0F172A]">{fmtNum(item.demand_during_lead_time)} units</strong>
                </p>
              </div>

              {/* Step 2: Safety Stock */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    2. Stochastic Safety Stock (SS)
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#0C3B66] tabular-nums">
                    {fmtNum(item.safety_stock)} units
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                  <div className="rounded-md bg-[#F6F8FA] px-2.5 py-1.5 text-[#475569]">
                    <div className="text-[10px] text-[#64748B] font-sans">Demand Variance Term (L̄ × σd²)</div>
                    {fmtNum1(item.lead_time_mean)} × {fmtNum2(item.demand_std)}² ={' '}
                    <strong className="text-[#0F172A]">{fmtNum1(item.demand_variance_term)}</strong>
                  </div>
                  <div className="rounded-md bg-[#F6F8FA] px-2.5 py-1.5 text-[#475569]">
                    <div className="text-[10px] text-[#64748B] font-sans">Lead-Time Variance Term (d̄² × σL²)</div>
                    {fmtNum2(item.avg_daily_demand)}² × {fmtNum1(item.lead_time_std)}² ={' '}
                    <strong className="text-[#0F172A]">{fmtNum1(item.lead_time_variance_term)}</strong>
                  </div>
                </div>
                <p className="font-mono text-[11px] text-[#475569] bg-[#EEF4F9]/75 border border-[#CFE0EE] rounded-md px-2.5 py-1.5 tabular-nums">
                  SS = z ({item.service_factor_z} for {item.abc_ved_category} · {item.csl_target_pct}% CSL) × √(
                  {fmtNum1(item.demand_variance_term)} + {fmtNum1(item.lead_time_variance_term)}) = {item.service_factor_z} ×{' '}
                  {fmtNum1(combinedSigma)} = <strong className="text-[#0C3B66]">{fmtNum(item.safety_stock)} units</strong>
                </p>
              </div>

              {/* Step 3: Reorder Point & Position Check */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    3. Reorder Point (ROP) vs. Current Inventory Position
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#0C3B66] tabular-nums">
                    ROP = {fmtNum(item.rop)} units
                  </span>
                </div>
                <p className="font-mono text-[11px] text-[#475569] bg-[#F6F8FA] rounded-md px-2.5 py-1.5 tabular-nums">
                  ROP = {fmtNum(item.demand_during_lead_time)} + {fmtNum(item.safety_stock)} ={' '}
                  <strong className="text-[#0F172A]">{fmtNum(item.rop)} units</strong>
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums pt-0.5">
                  <span className="text-[#64748B]">
                    Inventory Position = On-Hand ({fmtNum(item.on_hand_qty)}) + On-Order ({fmtNum(item.on_order_qty)}) ={' '}
                    <strong className="text-[#0F172A]">{fmtNum(item.inventory_position)}</strong>
                  </span>
                  <Badge variant={item.needs_reorder ? 'critical' : 'success'} dot>
                    {item.needs_reorder
                      ? `Below ROP by ${fmtNum(Math.max(0, item.rop - item.inventory_position))} units`
                      : `Above ROP by ${fmtNum(item.inventory_position - item.rop)} units`}
                  </Badge>
                </div>
              </div>

              {/* Step 4: EOQ, FEFO RSL Cap & Final Recommendation */}
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    4. Unconstrained EOQ & FEFO Remaining-Shelf-Life Cap
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#0C3B66] tabular-nums">
                    System Q* = {fmtNum(item.system_recommended_qty)} units
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                  <div className="rounded-md bg-[#F6F8FA] border border-[#E2E8F0] p-2">
                    <div className="text-[10px] text-[#64748B]">Unconstrained EOQ</div>
                    <div className="font-semibold text-[#0F172A] mt-0.5">{fmtNum(item.eoq)}</div>
                  </div>
                  <div className="rounded-md bg-[#F6F8FA] border border-[#E2E8F0] p-2">
                    <div className="text-[10px] text-[#64748B]">RSL Demand (D_RSL)</div>
                    <div className="font-semibold text-[#0F172A] mt-0.5">{fmtNum(item.fefo_rsl_demand_cap)}</div>
                  </div>
                  <div className="rounded-md bg-[#F6F8FA] border border-[#E2E8F0] p-2">
                    <div className="text-[10px] text-[#64748B]">Proj. Inv. Arrival (Î_L)</div>
                    <div className="font-semibold text-[#0F172A] mt-0.5">{fmtNum(item.projected_inventory_at_arrival)}</div>
                  </div>
                  <div className="rounded-md bg-[#EDF7F5] border border-[#CBE9E2] p-2">
                    <div className="text-[10px] text-[#237A6B]">FEFO Net Cap</div>
                    <div className="font-semibold text-[#1F7A63] mt-0.5">{fmtNum(item.fefo_cap)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-[#F1F5F9] tabular-nums">
                  <span className="text-[#64748B]">
                    Active PO Qty: <strong className="text-[#0F172A]">{fmtNum(item.recommended_qty)} units</strong> ×{' '}
                    {fmtUSD2(item.unit_cost_usd)}/unit
                  </span>
                  <span className="font-semibold text-[#0C3B66]">
                    Est. Procurement Cost: {fmtUSD2(item.estimated_cost_usd)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* Human-in-the-Loop PO Details Form */
          <div className="space-y-4">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
              <div>
                <div className="text-[11px] text-[#64748B]">System Glass-Box Recommendation (Q*)</div>
                <div className="text-sm font-semibold text-[#0C3B66] mt-0.5">
                  {fmtNum(item.system_recommended_qty)} units ({fmtUSD2(item.system_recommended_qty * item.unit_cost_usd)})
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#64748B]">Current Draft PO Cost</div>
                <div className="text-sm font-semibold text-[#0F172A] mt-0.5">
                  {fmtUSD2(previewCost)}
                </div>
              </div>
            </div>

            {isModifiedFromSystem ? (
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 flex items-center gap-2 text-xs text-[#92400E]">
                <AlertTriangle className="h-4 w-4 text-[#B45309] shrink-0" />
                <span>
                  Manual override active ({parsedQty > item.system_recommended_qty ? '+' : ''}
                  {fmtNum(parsedQty - item.system_recommended_qty)} units vs. Q*). Document your override rationale below for audit traceability.
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Recommended Order Quantity (Units)
                </label>
                <Input
                  type="number"
                  min={0}
                  step={10}
                  value={qty}
                  onChange={(e) => {
                    setQty(e.target.value);
                    if (status === 'Pending' || status === 'Deferred') {
                      setStatus('Modified');
                    }
                  }}
                  className="tabular-nums font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Approval Status
                </label>
                <Select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApprovalStatus)}
                  containerClassName="w-full"
                  options={[
                    { value: 'Pending', label: 'Pending Review' },
                    { value: 'Approved', label: 'Approved for PO' },
                    { value: 'Modified', label: 'Modified (Human Override)' },
                    { value: 'Deferred', label: 'Deferred / Hold' },
                  ]}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Assigned Supplier
                </label>
                <Select
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  containerClassName="w-full"
                  options={supplierOptions.map((s) => ({ value: s, label: s }))}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0F172A] mb-1">
                  Expected Arrival Date (Berbera–Hargeisa)
                </label>
                <Input
                  type="date"
                  value={expectedArrival}
                  onChange={(e) => setExpectedArrival(e.target.value)}
                  className="tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Override Reason (Audit Trail)
              </label>
              <Input
                placeholder="e.g., Adjusted for upcoming Gu rainy season clinic tender or Berbera customs buffer..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0F172A] mb-1">
                Procurement Officer Notes
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional PO delivery instructions, batch shelf-life requirement (>= 18 months), or supplier terms..."
                className={cn(
                  'w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A]',
                  'placeholder:text-[#94A3B8] focus:outline-none focus:border-[#0C3B66] focus:ring-2 focus:ring-[#0C3B66]/15',
                )}
              />
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
