import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  Menu,
  Calendar,
  AlertTriangle,
  Clock,
  ChevronRight,
  CheckCircle2,
  WifiOff,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useConnectionState } from '@/lib/useApi';
import { cn } from '@/lib/utils';
import type { Alert, InventorySku } from '@/types/pharmaflow';
import { Badge, statusVariant } from '@/components/ui';

const ROUTE_TITLES: Record<string, { title: string; subtitle: string }> = {
  '/': { title: 'Executive Overview', subtitle: 'Portfolio health & Berbera–Hargeisa supply status' },
  '/forecasting': { title: 'Demand Forecasting', subtitle: 'Syntetos–Boylan routing & multi-model accuracy benchmarks' },
  '/inventory': { title: 'Inventory Management', subtitle: '50-SKU oral formulary stock positions & batch inspection' },
  '/replenishment': { title: 'Replenishment & Purchase Orders', subtitle: 'Glass-box probabilistic ROP, ABC-VED & FEFO order workbench' },
  '/expiry': { title: 'Expiry Risk Management', subtitle: 'Lot-level FEFO priority & remaining shelf-life exposure' },
  '/simulation': { title: 'Simulation Studio', subtitle: 'Monte Carlo policy benchmarking (N = 30 CRN replications)' },
  '/data': { title: 'Data Management', subtitle: 'Odoo 16/17 ERP ingestion, schema checks & DuckDB cache' },
  '/settings': { title: 'Settings', subtitle: 'ABC-VED service targets, corridor lead times & methodology' },
};

const PERIODS = [
  'FY 2025 Replay · Berbera–Hargeisa',
  'Q4 2025 · Deyr Surge Window',
  'Q2 2025 · Gu Surge Window',
];

export interface TopBarProps {
  onOpenMobile: () => void;
}

export function TopBar({ onOpenMobile }: TopBarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const conn = useConnectionState();

  const [period, setPeriod] = useState(PERIODS[0]);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [skus, setSkus] = useState<InventorySku[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);

  const searchRef = useRef<HTMLDivElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    api.inventory().then((r) => {
      if (active) setSkus(r.data.items);
    });
    api.overview().then((r) => {
      if (active) setAlerts(r.data.alerts ?? []);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (alertRef.current && !alertRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return skus.slice(0, 6);
    return skus
      .filter(
        (s) =>
          s.sku_id.toLowerCase().includes(q) ||
          s.product_name.toLowerCase().includes(q) ||
          s.generic_name.toLowerCase().includes(q) ||
          s.therapeutic_class.toLowerCase().includes(q),
      )
      .slice(0, 7);
  }, [query, skus]);

  const meta = ROUTE_TITLES[pathname] ?? {
    title: 'PharmaFlow DSS',
    subtitle: 'Pharmaceutical supply chain intelligence',
  };

  const handleSelectSku = (skuId: string) => {
    setSearchOpen(false);
    setQuery('');
    navigate(`/inventory?sku=${encodeURIComponent(skuId)}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearchOpen(false);
    if (matches.length === 1) {
      navigate(`/inventory?sku=${encodeURIComponent(matches[0].sku_id)}`);
    } else {
      navigate(`/inventory?search=${encodeURIComponent(q)}`);
    }
  };

  const isLive = conn === 'live';

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-4 lg:px-6 flex items-center justify-between gap-3">
      {/* Left: Mobile toggle + page title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          className="lg:hidden rounded-md border border-[#E2E8F0] p-2 text-[#475569] hover:bg-[#F6F8FA]"
          aria-label="Open navigation"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display text-[15px] sm:text-[16px] font-semibold text-[#0F172A] tracking-[-0.015em] truncate">
            {meta.title}
          </h1>
          <p className="hidden md:block text-[11px] text-[#64748B] truncate">{meta.subtitle}</p>
        </div>
      </div>

      {/* Right: Global SKU search + period + sync pill + bell + user */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Global SKU Search */}
        <div ref={searchRef} className="relative hidden sm:block w-52 xl:w-64">
          <form onSubmit={handleSearchSubmit}>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              type="search"
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search SKU or medicine…"
              aria-label="Global SKU search"
              className="h-9 w-full rounded-md border border-[#E2E8F0] bg-[#F6F8FA] pl-8 pr-3 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:border-[#0C3B66] focus:ring-2 focus:ring-[#0C3B66]/15"
            />
          </form>

          {searchOpen ? (
            <div className="absolute right-0 mt-1.5 w-80 rounded-lg border border-[#E2E8F0] bg-white shadow-pop overflow-hidden z-40">
              <div className="px-3 py-2 border-b border-[#E2E8F0] bg-[#F6F8FA] flex items-center justify-between text-[11px] text-[#64748B]">
                <span>{query ? `Matching SKUs (${matches.length})` : 'Quick SKU jump'}</span>
                <span className="text-[10px]">Enter to filter</span>
              </div>
              {matches.length === 0 ? (
                <div className="px-3 py-6 text-center text-xs text-[#64748B]">
                  No medicines match “{query}”.
                </div>
              ) : (
                <ul className="max-h-72 overflow-y-auto divide-y divide-[#F1F5F9]">
                  {matches.map((s) => (
                    <li key={s.sku_id}>
                      <button
                        type="button"
                        onClick={() => handleSelectSku(s.sku_id)}
                        className="w-full px-3 py-2 text-left hover:bg-[#F6F8FA] flex items-center justify-between gap-2 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-medium text-[#0C3B66]">
                              {s.sku_id}
                            </span>
                            <span className="text-xs font-medium text-[#0F172A] truncate">
                              {s.product_name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#64748B] truncate tabular-nums">
                            {s.therapeutic_class} · {s.abc_ved_category} · {s.days_of_cover}d cover
                          </div>
                        </div>
                        <Badge variant={statusVariant(s.health_status)}>{s.health_status}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        {/* Reporting period selector */}
        <div className="hidden xl:flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 h-9">
          <Calendar className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
          <select
            aria-label="Reporting period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="bg-transparent text-xs font-medium text-[#1E293B] focus:outline-none cursor-pointer pr-1"
          >
            {PERIODS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        {/* Data sync status pill */}
        <button
          type="button"
          onClick={() => navigate('/data')}
          title={isLive ? 'Connected to live FastAPI + DuckDB engine' : 'Serving in-browser calibrated synthetic fallback'}
          className={cn(
            'hidden md:inline-flex items-center gap-1.5 rounded-md border px-2.5 h-8 text-[11px] font-medium transition-colors',
            isLive
              ? 'border-[#CBE9E2] bg-[#EDF7F5] text-[#1F7A63] hover:bg-[#DCF1EC]'
              : 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]',
          )}
        >
          {isLive ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-[#2F8F7F]" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-[#D97706]" />
          )}
          <span>{isLive ? 'Live DuckDB' : 'Calibrated Synthetic'}</span>
        </button>

        {/* Notification bell popover */}
        <div ref={alertRef} className="relative">
          <button
            type="button"
            onClick={() => setAlertsOpen((o) => !o)}
            aria-label="Supply chain alerts"
            className="relative flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F6F8FA] hover:text-[#0F172A] transition-colors"
          >
            <Bell className="h-4 w-4" />
            {alerts.length > 0 ? (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-semibold text-white tabular-nums">
                {alerts.length}
              </span>
            ) : null}
          </button>

          {alertsOpen ? (
            <div className="absolute right-0 mt-1.5 w-80 sm:w-96 rounded-lg border border-[#E2E8F0] bg-white shadow-pop overflow-hidden z-40">
              <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F6F8FA] flex items-center justify-between">
                <div>
                  <div className="font-display text-xs font-semibold text-[#0F172A]">Active supply chain alerts</div>
                  <div className="text-[11px] text-[#64748B]">Stockout &amp; FEFO expiry triggers</div>
                </div>
                <Badge variant="critical">{alerts.length} open</Badge>
              </div>
              <ul className="max-h-80 overflow-y-auto divide-y divide-[#F1F5F9]">
                {alerts.length === 0 ? (
                  <li className="px-4 py-6 text-center text-xs text-[#64748B]">No active alerts.</li>
                ) : (
                  alerts.map((a) => {
                    const isExpiry = a.type.toLowerCase().includes('expir');
                    return (
                      <li key={a.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setAlertsOpen(false);
                            navigate(isExpiry ? '/expiry' : `/inventory?sku=${encodeURIComponent(a.sku_id)}`);
                          }}
                          className="w-full px-4 py-3 text-left hover:bg-[#F6F8FA] flex items-start gap-2.5 transition-colors"
                        >
                          <div
                            className={cn(
                              'mt-0.5 h-6 w-6 rounded-md flex items-center justify-center shrink-0',
                              isExpiry ? 'bg-[#FFFBEB] text-[#B45309]' : 'bg-[#FEF2F2] text-[#B91C1C]',
                            )}
                          >
                            {isExpiry ? <Clock className="h-3.5 w-3.5" /> : <AlertTriangle className="h-3.5 w-3.5" />}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#0F172A] truncate">
                                {a.product_name}
                              </span>
                              <Badge variant={statusVariant(a.severity)}>{a.severity}</Badge>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#64748B] leading-snug">{a.message}</p>
                          </div>
                          <ChevronRight className="h-3.5 w-3.5 text-[#CBD5E1] mt-1 shrink-0" />
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
              <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F6F8FA] flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setAlertsOpen(false);
                    navigate('/replenishment');
                  }}
                  className="font-medium text-[#0C3B66] hover:underline"
                >
                  Open Replenishment Workbench →
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAlertsOpen(false);
                    navigate('/expiry');
                  }}
                  className="font-medium text-[#475569] hover:text-[#0F172A]"
                >
                  Expiry Matrix
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* User profile */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#E2E8F0]">
          <div className="h-8 w-8 rounded-md bg-[#0C3B66] text-white flex items-center justify-center text-xs font-semibold shrink-0">
            AM
          </div>
          <div className="hidden lg:block leading-tight">
            <div className="text-xs font-semibold text-[#0F172A]">Ahmed</div>
            <div className="text-[11px] text-[#64748B]">Managing Director</div>
          </div>
        </div>
      </div>
    </header>
  );
}
