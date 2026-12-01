import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  TrendingUp,
  Package,
  ClipboardCheck,
  CalendarClock,
  FlaskConical,
  Database,
  Settings,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof LayoutDashboard;
  group: 'core' | 'system';
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Executive Overview', shortLabel: 'Overview', icon: LayoutDashboard, group: 'core' },
  { to: '/forecasting', label: 'Demand Forecasting', shortLabel: 'Forecasting', icon: TrendingUp, group: 'core' },
  { to: '/inventory', label: 'Inventory Management', shortLabel: 'Inventory', icon: Package, group: 'core' },
  { to: '/replenishment', label: 'Replenishment & POs', shortLabel: 'Replenishment', icon: ClipboardCheck, group: 'core' },
  { to: '/expiry', label: 'Expiry Risk Management', shortLabel: 'Expiry Risk', icon: CalendarClock, group: 'core' },
  { to: '/simulation', label: 'Simulation Studio', shortLabel: 'Simulation', icon: FlaskConical, group: 'core' },
  { to: '/data', label: 'Data Management', shortLabel: 'Data & ERP', icon: Database, group: 'system' },
  { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: Settings, group: 'system' },
];

export interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const coreItems = NAV_ITEMS.filter((n) => n.group === 'core');
  const sysItems = NAV_ITEMS.filter((n) => n.group === 'system');

  const renderNav = (compact: boolean) => (
    <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
      {/* Real Brand Logo Header */}
      <div
        className={cn(
          'flex h-16 items-center border-b border-[#E2E8F0] shrink-0 bg-white',
          compact ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {compact ? (
          <img
            src="/pharmaflow-mark.png"
            alt="PharmaFlow"
            className="h-8 w-8 object-contain select-none"
          />
        ) : (
          <img
            src="/pharmaflow-logo.jpg"
            alt="PharmaFlow — Intelligence & Inventory Solutions"
            className="h-9 w-auto max-w-[186px] object-contain mix-blend-multiply select-none"
          />
        )}
        {mobileOpen ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9]"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {/* Navigation items */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          {!compact ? (
            <div className="px-2.5 mb-2 text-[11px] font-medium text-[#64748B]">
              Supply chain modules
            </div>
          ) : null}
          <ul className="space-y-0.5">
            {coreItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    onClick={onCloseMobile}
                    title={compact ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                        compact && 'justify-center px-2',
                        isActive
                          ? 'bg-[#0C3B66] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-[#8FD4C8]' : 'text-[#64748B] group-hover:text-[#0C3B66]',
                          )}
                        />
                        {!compact ? <span className="truncate">{item.label}</span> : null}
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="pt-3 border-t border-[#E2E8F0]/75">
          {!compact ? (
            <div className="px-2.5 mb-2 text-[11px] font-medium text-[#64748B]">
              System &amp; ERP
            </div>
          ) : null}
          <ul className="space-y-0.5">
            {sysItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    onClick={onCloseMobile}
                    title={compact ? item.label : undefined}
                    className={({ isActive }) =>
                      cn(
                        'group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition-colors',
                        compact && 'justify-center px-2',
                        isActive
                          ? 'bg-[#0C3B66] text-white'
                          : 'text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          className={cn(
                            'h-4 w-4 shrink-0',
                            isActive ? 'text-[#8FD4C8]' : 'text-[#64748B] group-hover:text-[#0C3B66]',
                          )}
                        />
                        {!compact ? <span className="truncate">{item.label}</span> : null}
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>

      {/* Footer collapse button + corridor tag */}
      <div className="border-t border-[#E2E8F0] p-3 shrink-0 space-y-2">
        {!compact ? (
          <div className="rounded-md bg-[#F6F8FA] border border-[#E2E8F0] px-2.5 py-2">
            <div className="text-[11px] font-semibold text-[#0F172A] tabular-nums">Somali EML 2019 · 50 SKUs</div>
            <div className="text-[11px] text-[#64748B] mt-0.5">Berbera–Hargeisa Corridor</div>
          </div>
        ) : null}
        <button
          type="button"
          onClick={onToggleCollapse}
          className={cn(
            'hidden lg:flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors',
            compact && 'justify-center',
          )}
          title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {compact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!compact ? <span>Collapse sidebar</span> : null}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop rail */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-[width] duration-200 h-screen sticky top-0',
          collapsed ? 'w-[68px]' : 'w-[244px]',
        )}
      >
        {renderNav(collapsed)}
      </aside>

      {/* Mobile slide-over */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/35"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 w-[256px] max-w-[85vw] h-full shadow-pop">
            {renderNav(false)}
          </div>
        </div>
      ) : null}
    </>
  );
}
