'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { DATA_MODES, DataModeSwitch, DataSourceBadge, useDataSourceStatus } from '@/components/DataModeSwitch';
import { useTelemetry } from '@/components/TelemetryProvider';

interface NavItem {
  label: string;
  href: string;
  icon: (active: boolean) => JSX.Element;
}

const iconProps = (active: boolean) => ({
  className: 'w-7 h-7',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: active ? 2.2 : 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
});

const navItems: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: (active) => (
      <svg {...iconProps(active)} fill={active ? 'currentColor' : 'none'}>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    label: 'Analytics',
    href: '/analytics',
    icon: (active) => (
      <svg {...iconProps(active)} fill={active ? 'currentColor' : 'none'}>
        <rect x="4" y="12" width="4" height="8" rx="1" />
        <rect x="10" y="4" width="4" height="16" rx="1" />
        <rect x="16" y="8" width="4" height="12" rx="1" />
      </svg>
    ),
  },
  {
    label: 'AI Center',
    href: '/ai-center',
    icon: (active) => (
      <svg {...iconProps(active)} fill={active ? 'currentColor' : 'none'}>
        <path d="M12 2.5l2.2 7.3 7.3 2.2-7.3 2.2-2.2 7.3-2.2-7.3L2.5 12l7.3-2.2z" />
      </svg>
    ),
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: (active) => (
      <svg {...iconProps(active)}>
        <path d="M3.5 6h17M3.5 12h17M3.5 18h17" />
        <circle cx="9" cy="6" r="2.2" fill={active ? 'currentColor' : 'white'} />
        <circle cx="15" cy="12" r="2.2" fill={active ? 'currentColor' : 'white'} />
        <circle cx="7.5" cy="18" r="2.2" fill={active ? 'currentColor' : 'white'} />
      </svg>
    ),
  },
];

function isActive(pathname: string, href: string) {
  return pathname === href || pathname === `${href}/`;
}

export function Navbar() {
  const pathname = usePathname();

  return (
    <>
      {/* Desktop */}
      <nav className="hidden md:block sticky top-0 z-50 bg-primary shadow-lg">
        <div className="container mx-auto px-4">
          <div className="flex flex-wrap items-center justify-between gap-y-2 py-3 min-h-16">
            <Link href="/" className="flex items-center">
              <span className="text-xl font-bold text-white">Mechasense</span>
            </Link>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm font-medium transition-colors hover:text-white ${
                    isActive(pathname, item.href) ? 'text-white border-b-2 border-white pb-1' : 'text-lightgray'
                  }`}
                >
                  {item.label}
                </Link>
              ))}

              <div className="flex items-center gap-2">
                <DataModeSwitch />
                <DataSourceBadge />
              </div>
            </div>
          </div>
        </div>
      </nav>

      <MobileNav pathname={pathname} />
    </>
  );
}

function MobileNav({ pathname }: { pathname: string }) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const { dot, label } = useDataSourceStatus();

  useEffect(() => {
    setSheetOpen(false);
  }, [pathname]);

  return (
    <>
      {/* Top bar */}
      <header className="md:hidden sticky top-0 z-50 bg-white border-b border-gray-200">
        <div className="flex items-center justify-between h-14 px-4">
          <Link href="/" className="text-2xl font-bold tracking-tight text-primary">
            Mechasense
          </Link>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-full border border-gray-300 active:bg-gray-100"
            aria-haspopup="dialog"
            aria-label={`Data source: ${label}. Change data source`}
          >
            <span className={`status-dot w-2.5 h-2.5 ${dot}`}></span>
            <span className="text-xs font-semibold text-gray-800 whitespace-nowrap">{label}</span>
          </button>
        </div>
      </header>

      {/* Bottom tab bar */}
      {pathname !== '/' && (
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white border-t border-gray-200 pb-[env(safe-area-inset-bottom)]"
          aria-label="Main navigation"
        >
          <div className="grid grid-cols-4 h-14">
            {navItems.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center justify-center active:scale-90 transition-transform ${
                    active ? 'text-primary' : 'text-gray-800'
                  }`}
                >
                  {item.icon(active)}
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {sheetOpen && <DataSourceSheet onClose={() => setSheetOpen(false)} />}
    </>
  );
}

function DataSourceSheet({ onClose }: { onClose: () => void }) {
  const { mode, setMode } = useTelemetry();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="md:hidden fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Data source">
      <div className="absolute inset-0 bg-black/40" onClick={onClose}></div>
      <div className="absolute bottom-0 inset-x-0 bg-white rounded-t-2xl pb-[env(safe-area-inset-bottom)] animate-sheet-up">
        <div className="w-10 h-1 rounded-full bg-gray-300 mx-auto mt-3"></div>
        <h2 className="text-center font-semibold text-gray-900 py-3 border-b border-gray-200">Data Source</h2>
        <div role="radiogroup">
          {DATA_MODES.map((m) => {
            const selected = mode === m.value;
            return (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => {
                  setMode(m.value);
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left active:bg-gray-100"
              >
                <span>
                  <span className="block font-semibold text-gray-900">{m.label}</span>
                  <span className="block text-sm text-gray-500">{m.description}</span>
                </span>
                <span
                  className={`shrink-0 w-5 h-5 rounded-full border-2 ${
                    selected ? 'border-primary bg-primary shadow-[inset_0_0_0_3px_white]' : 'border-gray-300'
                  }`}
                ></span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-4 border-t border-gray-200 font-medium text-gray-700 active:bg-gray-100"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
