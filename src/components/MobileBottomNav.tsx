import type { ReactNode } from 'react';
import { cn } from '@manacommunityapp/ui-kit';

interface MobileBottomNavProps {
  activeGroup: 'home' | 'community' | 'services' | 'market' | 'account';
  onNavigate: (href: string) => void;
}

interface NavTab {
  id: MobileBottomNavProps['activeGroup'];
  label: string;
  href: string;
  icon: (active: boolean) => ReactNode;
}

const TABS: readonly NavTab[] = [
  {
    id: 'home',
    label: 'Home',
    href: '/',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1z" />
      </svg>
    ),
  },
  {
    id: 'community',
    label: 'Community',
    href: '/visitors',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    id: 'services',
    label: 'Services',
    href: '/bookings',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
  },
  {
    id: 'market',
    label: 'Market',
    href: '/marketplace',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 9l1.5-5h15L21 9" />
        <path d="M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9" />
        <path d="M9 20v-6h6v6" />
      </svg>
    ),
  },
  {
    id: 'account',
    label: 'Account',
    href: '/my-mana',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20a8 8 0 0 1 16 0" />
      </svg>
    ),
  },
];

export function resolveMobileBottomGroup(pathname: string): MobileBottomNavProps['activeGroup'] {
  if (pathname === '/' || pathname === '') return 'home';
  if (
    pathname.startsWith('/marketplace') ||
    pathname === '/fresh' ||
    pathname === '/deals' ||
    pathname.startsWith('/deals/') ||
    pathname === '/offers' ||
    pathname === '/my-claims' ||
    pathname === '/group-buying' ||
    pathname === '/bazaar' ||
    pathname === '/procurement' ||
    pathname === '/jewellery' ||
    pathname === '/interiors' ||
    pathname === '/food' ||
    pathname.startsWith('/food/') ||
    pathname === '/pets' ||
    pathname === '/vehicle-care' ||
    pathname === '/kitty-party' ||
    pathname === '/travel' ||
    pathname === '/wellness' ||
    pathname.startsWith('/wellness/') ||
    pathname === '/wellness-basket'
  ) {
    return 'market';
  }
  if (
    pathname === '/my-mana' ||
    pathname === '/settings/notifications' ||
    pathname === '/privacy' ||
    pathname === '/privacy-settings' ||
    pathname === '/my-data' ||
    pathname === '/property' ||
    pathname === '/household' ||
    pathname === '/daily-help' ||
    pathname === '/kyc' ||
    pathname === '/workforce' ||
    pathname === '/analytics' ||
    pathname.startsWith('/analytics/') ||
    pathname === '/wallet' ||
    pathname === '/mobility' ||
    pathname === '/vouchers' ||
    pathname === '/society-dues' ||
    pathname === '/upi-payments' ||
    pathname === '/personal-finance' ||
    pathname === '/insurance'
  ) {
    return 'account';
  }
  if (
    pathname === '/bookings' ||
    pathname === '/facilities' ||
    pathname === '/helpdesk' ||
    pathname === '/health' ||
    pathname === '/health-safety' ||
    pathname === '/ai-chat' ||
    pathname === '/mkit' ||
    pathname === '/resident-tools' ||
    pathname.startsWith('/services/') ||
    pathname === '/wearables' ||
    pathname === '/connected-health' ||
    pathname === '/pooja'
  ) {
    return 'services';
  }
  return 'community';
}

export default function MobileBottomNav({ activeGroup, onNavigate }: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md safe-area-bottom lg:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((tab) => {
          const active = tab.id === activeGroup;
          return (
            <li key={tab.id}>
              <a
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate(tab.href);
                }}
                className={cn(
                  'flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium transition-colors',
                  active
                    ? 'font-semibold text-[var(--primary)]'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]',
                )}
              >
                {tab.icon(active)}
                <span>{tab.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
