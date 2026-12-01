import { useEffect, useState } from 'react';
import {
  Save,
  RotateCcw,
  ShieldCheck,
  Ship,
  Sliders,
  GraduationCap,
  CheckCircle2,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import type { SettingsResponse } from '@/types/pharmaflow';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
  SyntheticBanner,
  useToast,
} from '@/components/ui';

const MATRIX_ROWS: Array<{ abc: string; V: string; E: string; D: string }> = [
  { abc: 'A (High Value · ~70%)', V: 'Cat I (99%)', E: 'Cat I (99%)', D: 'Cat I (99%)' },
  { abc: 'B (Med Value · ~20%)', V: 'Cat I (99%)', E: 'Cat II (95%)', D: 'Cat II (95%)' },
  { abc: 'C (Low Value · ~10%)', V: 'Cat I (99%)', E: 'Cat II (95%)', D: 'Cat III (90%)' },
];

export default function SettingsPage() {
  const { toast } = useToast();
  const { data, loading, setData } = useApi(() => api.settings(), []);
  const [form, setForm] = useState<SettingsResponse | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setForm(structuredClone(data));
  }, [data]);

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await api.patchSettings({
        abc_ved_targets: form.abc_ved_targets,
        corridor_lead_time: form.corridor_lead_time,
        cost_parameters: form.cost_parameters,
        fefo_policy: form.fefo_policy,
      });
      setData(res.data);
      setForm(structuredClone(res.data));
      toast({
        title: 'Policy parameters saved',
        description:
          res.source === 'api'
            ? 'Updated live DuckDB replenishment & FEFO parameters.'
            : 'Saved in local calibrated fallback session.',
        tone: 'success',
      });
    } catch (e) {
      toast({
        title: 'Failed to save settings',
        description: e instanceof Error ? e.message : 'Unexpected error',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!data) return;
    setForm(structuredClone(data));
    toast({ title: 'Reverted unsaved changes', tone: 'info' });
  };

  if (loading && !form) {
    return (
      <div className="space-y-5">
        <SyntheticBanner />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Skeleton className="h-72 rounded-lg" />
          <Skeleton className="h-72 rounded-lg" />
        </div>
      </div>
    );
  }

  if (!form) return null;

  const {
    abc_ved_targets: targets,
    corridor_lead_time: lt,
    cost_parameters: cost,
    fefo_policy: fefo,
    academic_disclosure: acad,
  } = form;

  return (
    <div className="space-y-5">
      <SyntheticBanner dataOrigin={form.data_origin} />

      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#0F172A]">
            Decision-Support Policy Configuration
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Adjust ABC-VED service levels, Berbera–Hargeisa corridor lead times, and FEFO order-cap parameters.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="md"
            onClick={handleResetDefaults}
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          >
            Revert
          </Button>
          <Button
            variant="primary"
            size="md"
            loading={saving}
            onClick={() => void handleSave()}
            icon={<Save className="h-3.5 w-3.5" />}
          >
            Save Configuration
          </Button>
        </div>
      </div>

      {/* Main 2-column configuration grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* ABC-VED Service Targets */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#0C3B66]" />
              <CardTitle>ABC-VED Cycle Service Level (CSL) Targets</CardTitle>
            </div>
            <CardDescription>
              Maps the 9-cell economic (ABC) × clinical criticality (VED) matrix to target service levels and normal z-factors
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* Cat I */}
              <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2]/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">Category I</span>
                  <Badge variant="critical">Vital / Class A</Badge>
                </div>
                <div className="space-y-2">
                  <label className="block text-[11px] text-[#64748B]">
                    Target CSL (%)
                    <Input
                      type="number"
                      step="0.5"
                      min={80}
                      max={99.9}
                      className="mt-1 tabular-nums"
                      value={targets.category_i_csl}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          abc_ved_targets: { ...targets, category_i_csl: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="block text-[11px] text-[#64748B]">
                    Service Factor (z)
                    <Input
                      type="number"
                      step="0.01"
                      className="mt-1 tabular-nums"
                      value={targets.category_i_z}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          abc_ved_targets: { ...targets, category_i_z: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              {/* Cat II */}
              <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB]/40 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">Category II</span>
                  <Badge variant="warning">Essential / B</Badge>
                </div>
                <div className="space-y-2">
                  <label className="block text-[11px] text-[#64748B]">
                    Target CSL (%)
                    <Input
                      type="number"
                      step="0.5"
                      min={75}
                      max={99}
                      className="mt-1 tabular-nums"
                      value={targets.category_ii_csl}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          abc_ved_targets: { ...targets, category_ii_csl: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="block text-[11px] text-[#64748B]">
                    Service Factor (z)
                    <Input
                      type="number"
                      step="0.005"
                      className="mt-1 tabular-nums"
                      value={targets.category_ii_z}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          abc_ved_targets: { ...targets, category_ii_z: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              {/* Cat III */}
              <div className="rounded-lg border border-[#CFE0EE] bg-[#EEF4F9]/45 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#0F172A]">Category III</span>
                  <Badge variant="brand">Desirable / C</Badge>
                </div>
                <div className="space-y-2">
                  <label className="block text-[11px] text-[#64748B]">
                    Target CSL (%)
                    <Input
                      type="number"
                      step="0.5"
                      min={70}
                      max={98}
                      className="mt-1 tabular-nums"
                      value={targets.category_iii_csl}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          abc_ved_targets: { ...targets, category_iii_csl: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                  <label className="block text-[11px] text-[#64748B]">
                    Service Factor (z)
                    <Input
                      type="number"
                      step="0.01"
                      className="mt-1 tabular-nums"
                      value={targets.category_iii_z}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          abc_ved_targets: { ...targets, category_iii_z: Number(e.target.value) },
                        })
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* 9-Cell ABC-VED Matrix Reference */}
            <div className="rounded-lg border border-[#E2E8F0] overflow-hidden">
              <div className="px-3.5 py-2 bg-[#F6F8FA] border-b border-[#E2E8F0] text-[11px] font-medium text-[#475569]">
                ABC-VED 9-Cell Classification Matrix
              </div>
              <table className="w-full text-xs text-center border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-white text-[11px] text-[#64748B]">
                    <th className="py-2 px-3 text-left font-medium">Annual Spend (ABC)</th>
                    <th className="py-2 px-3 font-medium text-[#B91C1C]">Vital (V)</th>
                    <th className="py-2 px-3 font-medium text-[#B45309]">Essential (E)</th>
                    <th className="py-2 px-3 font-medium text-[#0C3B66]">Desirable (D)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.abc}>
                      <td className="py-2.5 px-3 text-left font-medium text-[#0F172A] tabular-nums">{row.abc}</td>
                      <td className="py-2.5 px-3"><Badge variant="critical">{row.V}</Badge></td>
                      <td className="py-2.5 px-3">
                        <Badge variant={row.E.includes('Cat I') ? 'critical' : 'warning'}>{row.E}</Badge>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge
                          variant={
                            row.D.includes('Cat I') ? 'critical' : row.D.includes('Cat II') ? 'warning' : 'brand'
                          }
                        >
                          {row.D}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Corridor Lead-Time Configuration */}
        <Card className="xl:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Ship className="h-4 w-4 text-[#0C3B66]" />
              <CardTitle>Import Corridor Lead-Time Profile</CardTitle>
            </div>
            <CardDescription>
              Maritime transit, Berbera Port customs clearance, and Hargeisa inland haulage parameters
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="block text-xs font-medium text-[#475569]">
              Corridor Name
              <Input
                className="mt-1"
                value={lt.corridor_name}
                onChange={(e) =>
                  setForm({ ...form, corridor_lead_time: { ...lt, corridor_name: e.target.value } })
                }
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-[#475569]">
                Min Lead Time (days)
                <Input
                  type="number"
                  className="mt-1 tabular-nums"
                  value={lt.lead_time_min_days}
                  onChange={(e) => {
                    const min = Number(e.target.value);
                    const max = lt.lead_time_max_days;
                    const mean = Math.round(((min + max) / 2) * 10) / 10;
                    const std = Math.round(((Math.max(0, max - min) / Math.sqrt(12)) * 10)) / 10;
                    setForm({
                      ...form,
                      corridor_lead_time: { ...lt, lead_time_min_days: min, lead_time_mean_days: mean, lead_time_std_days: std },
                    });
                  }}
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Max Lead Time (days)
                <Input
                  type="number"
                  className="mt-1 tabular-nums"
                  value={lt.lead_time_max_days}
                  onChange={(e) => {
                    const max = Number(e.target.value);
                    const min = lt.lead_time_min_days;
                    const mean = Math.round(((min + max) / 2) * 10) / 10;
                    const std = Math.round(((Math.max(0, max - min) / Math.sqrt(12)) * 10)) / 10;
                    setForm({
                      ...form,
                      corridor_lead_time: { ...lt, lead_time_max_days: max, lead_time_mean_days: mean, lead_time_std_days: std },
                    });
                  }}
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Mean Lead Time L̄ (days)
                <Input
                  type="number"
                  step="0.5"
                  className="mt-1 tabular-nums"
                  value={lt.lead_time_mean_days}
                  onChange={(e) =>
                    setForm({ ...form, corridor_lead_time: { ...lt, lead_time_mean_days: Number(e.target.value) } })
                  }
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Std Dev σL (days)
                <Input
                  type="number"
                  step="0.5"
                  className="mt-1 tabular-nums"
                  value={lt.lead_time_std_days}
                  onChange={(e) =>
                    setForm({ ...form, corridor_lead_time: { ...lt, lead_time_std_days: Number(e.target.value) } })
                  }
                />
              </label>
            </div>

            <div className="rounded-lg border border-[#DCE9F4] bg-[#EEF4F9]/75 p-3.5 text-xs text-[#0C3B66] space-y-1">
              <div className="font-semibold">Empirical Calibration Summary</div>
              <p className="text-[11px] leading-relaxed text-[#1E293B]">
                Under uniform corridor transit <span className="font-mono text-[#0C3B66]">L ~ U({lt.lead_time_min_days}, {lt.lead_time_max_days})</span>,
                the expected lead time is <span className="font-mono font-semibold text-[#0C3B66]">{lt.lead_time_mean_days}d</span> with standard
                deviation <span className="font-mono font-semibold text-[#0C3B66]">{lt.lead_time_std_days}d</span>. Lead-time variance
                (<span className="font-mono text-[#0C3B66]">d̄²·σL²</span>) typically dominates safety-stock sizing for fast-moving oral formulations.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Cost/FEFO Parameters + Academic Disclosure */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[#0C3B66]" />
              <CardTitle>EOQ Cost &amp; FEFO Expiry Controls</CardTitle>
            </div>
            <CardDescription>
              Economic Order Quantity inputs and shelf-life cap governance
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block text-xs font-medium text-[#475569]">
                Ordering Cost K ($)
                <Input
                  type="number"
                  className="mt-1 tabular-nums"
                  value={cost.ordering_cost_k_usd}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cost_parameters: { ...cost, ordering_cost_k_usd: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Holding Rate h
                <Input
                  type="number"
                  step="0.01"
                  className="mt-1 tabular-nums"
                  value={cost.holding_cost_rate_h}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cost_parameters: { ...cost, holding_cost_rate_h: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Shortage Penalty ×
                <Input
                  type="number"
                  step="0.5"
                  className="mt-1 tabular-nums"
                  value={cost.shortage_penalty_multiplier}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      cost_parameters: { ...cost, shortage_penalty_multiplier: Number(e.target.value) },
                    })
                  }
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-[#475569]">
                Expiry Warning Window (days)
                <Input
                  type="number"
                  className="mt-1 tabular-nums"
                  value={fefo.min_shelf_life_warning_days}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      fefo_policy: { ...fefo, min_shelf_life_warning_days: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <label className="block text-xs font-medium text-[#475569]">
                Critical Expiry Threshold (days)
                <Input
                  type="number"
                  className="mt-1 tabular-nums"
                  value={fefo.critical_expiry_days}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      fefo_policy: { ...fefo, critical_expiry_days: Number(e.target.value) },
                    })
                  }
                />
              </label>
            </div>

            <label className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-3.5 cursor-pointer">
              <input
                type="checkbox"
                checked={fefo.vital_override_enabled}
                onChange={(e) =>
                  setForm({
                    ...form,
                    fefo_policy: { ...fefo, vital_override_enabled: e.target.checked },
                  })
                }
                className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0C3B66] focus:ring-[#0C3B66]"
              />
              <div className="text-xs">
                <div className="font-semibold text-[#0F172A]">Enable Category I Vital-Item Override Rule</div>
                <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                  Guarantees essential life-saving oral formulations are not under-ordered when the FEFO Remaining Shelf-Life cap is tighter than lead-time cover.
                </p>
              </div>
            </label>
          </CardContent>
        </Card>

        {/* Academic Disclosure & Reproducibility Card */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#0C3B66]" />
              <CardTitle>Academic Disclosure &amp; Reproducibility Specification</CardTitle>
            </div>
            <CardDescription>
              Transparency statement distinguishing empirically calibrated synthetic research data from live wholesaler records
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Real Brand Identity Strip */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3">
              <img
                src="/pharmaflow-logo.jpg"
                alt="PharmaFlow — Intelligence & Inventory Solutions"
                className="h-10 w-auto object-contain mix-blend-multiply select-none"
              />
              <div className="text-right">
                <div className="text-xs font-semibold text-[#0F172A]">Decision Support Platform v1.0</div>
                <div className="text-[11px] text-[#64748B]">Somaliland Private Wholesale Supply Chain</div>
              </div>
            </div>

            <div className="rounded-lg border border-[#E2E8F0] bg-[#F6F8FA] p-4 space-y-2.5 text-xs">
              <div className="font-display font-semibold text-[#0F172A] text-sm">{acad.project_title}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[12px]">
                <div>
                  <span className="text-[#64748B]">Author: </span>
                  <span className="font-medium text-[#0F172A]">{acad.author}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Institution: </span>
                  <span className="font-medium text-[#0F172A]">{acad.institution}</span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[#64748B]">Dataset Origin: </span>
                  <span className="font-medium text-[#0F172A]">{acad.dataset_origin}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Deterministic PRNG Seed: </span>
                  <span className="font-mono font-semibold text-[#0C3B66]">{acad.seed}</span>
                </div>
                <div>
                  <span className="text-[#64748B]">Simulation Replications: </span>
                  <span className="font-mono font-semibold text-[#2F8F7F]">N = {acad.simulation_replications} (CRN)</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-[#E2E8F0] p-3 space-y-1">
                <div className="text-[11px] font-semibold text-[#0C3B66] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#2F8F7F]" /> Probabilistic Safety Stock &amp; ROP
                </div>
                <div className="font-mono text-[11px] text-[#0F172A]">SS = z × √(L̄ × σd² + d̄² × σL²)</div>
                <div className="font-mono text-[11px] text-[#0F172A]">ROP = d̄ × L̄ + SS</div>
              </div>
              <div className="rounded-lg border border-[#E2E8F0] p-3 space-y-1">
                <div className="text-[11px] font-semibold text-[#0C3B66] flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#2F8F7F]" /> EOQ &amp; FEFO Shelf-Life Cap
                </div>
                <div className="font-mono text-[11px] text-[#0F172A]">Q_EOQ = √(2 × D_ann × K / (h × c_u))</div>
                <div className="font-mono text-[11px] text-[#0F172A]">Q* = min(Q_EOQ, max(0, D_RSL − Î_L))</div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
