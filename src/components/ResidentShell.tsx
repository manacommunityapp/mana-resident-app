import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createAuthApi, type CommunityRoleContext } from '@manacommunityapp/api-sdk';
import { NavIcon, cn } from '@manacommunityapp/ui-kit';
import { api } from '../lib/api';

const auth = createAuthApi(api);

export interface ShellNavItem {
  id: string;
  label: string;
  href: string;
  disabled?: boolean;
  badge?: ReactNode;
}

export interface ShellNavGroup {
  id: string;
  title: string;
  items: readonly ShellNavItem[];
  defaultOpen?: boolean;
}

export interface ResidentShellProps {
  communityId?: number;
  communityName: string;
  unitLabel?: string;
  navGroups: readonly ShellNavGroup[];
  activeItemId: string;
  onNavigate: (href: string) => void;
  userMenu: ReactNode;
  children: ReactNode;
}

function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function SearchIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

function BuildingIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 21h18" />
      <path d="M5 21V7l7-4v18" />
      <path d="M19 21V11l-7-4" />
      <path d="M9 9v.01M9 13v.01M9 17v.01" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
      <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}

function ChevronDownIcon({ rotated = false, size = 15 }: { rotated?: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={cn('shrink-0 transition-transform duration-150', rotated && 'rotate-180')}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

function CollapseRailIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="9" y1="3" x2="9" y2="21" />
      {collapsed ? <polyline points="13 9 16 12 13 15" /> : <polyline points="16 9 13 12 16 15" />}
    </svg>
  );
}

function GridIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function SosIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export default function ResidentShell({
  communityId,
  communityName,
  unitLabel,
  navGroups,
  activeItemId,
  onNavigate,
  userMenu,
  children,
}: ResidentShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarFilter, setSidebarFilter] = useState('');
  const [groupOverrides, setGroupOverrides] = useState<Record<string, boolean>>({});

  // Header Community Switcher state
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [communities, setCommunities] = useState<CommunityRoleContext[] | null>(null);
  const [communitiesLoading, setCommunitiesLoading] = useState(false);
  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [switchError, setSwitchError] = useState('');
  const switcherRef = useRef<HTMLDivElement>(null);

  // Header Global Destination Search state
  const [destQuery, setDestQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (window.innerWidth >= 768) {
          setSearchOpen(true);
          setTimeout(() => desktopSearchInputRef.current?.focus(), 0);
        } else {
          setMobileSearchOpen(true);
          setTimeout(() => mobileSearchInputRef.current?.focus(), 0);
        }
      } else if (event.key === 'Escape') {
        setMobileOpen(false);
        setSwitcherOpen(false);
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (switcherOpen && switcherRef.current && !switcherRef.current.contains(target)) {
        setSwitcherOpen(false);
      }
      if (searchOpen && searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, [switcherOpen, searchOpen]);

  async function toggleSwitcher() {
    const next = !switcherOpen;
    setSwitcherOpen(next);
    if (next && communities === null && !communitiesLoading) {
      setCommunitiesLoading(true);
      setSwitchError('');
      try {
        const res = await auth.myCommunities();
        setCommunities(res.communities);
      } catch (err) {
        setSwitchError(err instanceof Error ? err.message : 'Could not load communities.');
      } finally {
        setCommunitiesLoading(false);
      }
    }
  }

  async function handleCommunitySwitch(targetId: number) {
    if (targetId === communityId) {
      setSwitcherOpen(false);
      return;
    }
    setSwitchingId(targetId);
    setSwitchError('');
    try {
      await auth.switchCommunity(targetId);
      window.location.assign('/');
    } catch (err) {
      setSwitchError(err instanceof Error ? err.message : 'Could not switch community.');
      setSwitchingId(null);
    }
  }

  const sidebarQuery = sidebarFilter.trim().toLowerCase();
  const visibleGroups = useMemo(() => {
    if (!sidebarQuery) return navGroups;
    return navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => item.label.toLowerCase().includes(sidebarQuery)),
      }))
      .filter((group) => group.items.length > 0);
  }, [navGroups, sidebarQuery]);

  const searchableItems = useMemo(() => {
    const q = destQuery.trim().toLowerCase();
    const list: Array<ShellNavItem & { groupTitle: string }> = [];
    for (const group of navGroups) {
      for (const item of group.items) {
        if (!q || item.label.toLowerCase().includes(q) || group.title.toLowerCase().includes(q)) {
          list.push({ ...item, groupTitle: group.title });
        }
      }
    }
    return list.slice(0, 14);
  }, [navGroups, destQuery]);

  const toggleGroup = (groupId: string, currentlyOpen: boolean) => {
    setGroupOverrides((prev) => ({ ...prev, [groupId]: !currentlyOpen }));
  };

  const renderSidebarNav = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && collapsed;
    return (
      <>
        {!compact ? (
          <div className="px-3 pt-2.5">
            <div className="relative">
              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#B4C5FF]/70">
                <SearchIcon size={13} />
              </span>
              <input
                type="search"
                value={sidebarFilter}
                onChange={(e) => setSidebarFilter(e.target.value)}
                placeholder="Filter menu…"
                aria-label="Filter navigation menu"
                className="h-8 w-full rounded-[0.5rem] border border-white/10 bg-white/10 pl-8 pr-7 text-[11px] text-[#EEF0FF] placeholder:text-[#B4C5FF]/70 outline-none transition-colors focus:border-[#B4C5FF] focus:bg-white/15"
              />
              {sidebarFilter ? (
                <button
                  type="button"
                  onClick={() => setSidebarFilter('')}
                  aria-label="Clear menu filter"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#B4C5FF] hover:text-white"
                >
                  <CloseIcon />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <nav aria-label="Resident navigation" className={cn('hide-scrollbar flex flex-1 flex-col gap-3 overflow-y-auto py-3', compact ? 'px-2' : 'px-3')}>
          {visibleGroups.length === 0 ? (
            <div className="px-2 py-6 text-center text-[11px] text-[#B4C5FF]">
              <p>No menu items match &ldquo;{sidebarFilter}&rdquo;</p>
              <button
                type="button"
                onClick={() => setSidebarFilter('')}
                className="mt-2 font-semibold text-[#EEF0FF] underline"
              >
                Clear filter
              </button>
            </div>
          ) : (
            visibleGroups.map((group, groupIndex) => {
              const hasActive = group.items.some((item) => item.id === activeItemId);
              const isOpen = compact || Boolean(sidebarQuery) ? true : (groupOverrides[group.id] ?? (hasActive || group.defaultOpen !== false));
              return (
                <div key={group.id} className={cn('space-y-1', groupIndex > 0 && 'border-t border-white/10 pt-3')}>
                  {!compact ? (
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => toggleGroup(group.id, isOpen)}
                      className="flex w-full items-center justify-between rounded-md px-3 py-1 text-left text-[10px] leading-[14px] font-semibold uppercase tracking-wider text-[#B4C5FF] transition-colors hover:bg-white/5 hover:text-white"
                    >
                      <span className="truncate">{group.title}</span>
                      <ChevronDownIcon rotated={!isOpen} size={13} />
                    </button>
                  ) : null}

                  {isOpen ? (
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const active = item.id === activeItemId;
                        return (
                          <li key={item.id}>
                            <a
                              href={item.href}
                              title={compact ? item.label : undefined}
                              aria-label={compact ? item.label : undefined}
                              aria-disabled={item.disabled ? 'true' : undefined}
                              aria-current={active ? 'page' : undefined}
                              onClick={(event) => {
                                event.preventDefault();
                                if (item.disabled) return;
                                onNavigate(item.href);
                                setMobileOpen(false);
                              }}
                              className={cn(
                                'flex w-full items-center rounded-[0.5rem] text-[11px] leading-[15px] font-medium transition-colors duration-120 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4C5FF]',
                                compact ? 'min-h-8 justify-center px-2' : 'min-h-8 gap-3 px-2.5 py-1.5',
                                active
                                  ? 'bg-[#E6FAF5] font-medium text-[#00513B] shadow-xs'
                                  : 'text-[#EEF0FF]/85 hover:bg-white/10 hover:text-white',
                                item.disabled && 'pointer-events-none opacity-40',
                              )}
                            >
                              <span
                                className={cn(
                                  'flex h-5 w-5 shrink-0 items-center justify-center',
                                  active ? 'text-[#006247]' : 'text-[#B4C5FF]',
                                )}
                                aria-hidden="true"
                              >
                                <NavIcon itemId={item.id} />
                              </span>
                              {!compact ? (
                                <>
                                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                  {item.badge ? <span className="shrink-0">{item.badge}</span> : null}
                                </>
                              ) : null}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              );
            })
          )}
        </nav>

        <div className="border-t border-white/10 p-3">
          <a
            href="/resident-tools"
            title={compact ? 'All modules & tools' : undefined}
            aria-label={compact ? 'All modules & tools' : undefined}
            onClick={(event) => {
              event.preventDefault();
              onNavigate('/resident-tools');
              setMobileOpen(false);
            }}
            className={cn(
              'flex items-center rounded-[0.5rem] border border-white/10 bg-white/5 text-[11px] leading-[15px] font-medium text-[#EEF0FF]/85 transition-colors hover:bg-white/10 hover:text-white',
              compact ? 'min-h-8 justify-center px-2' : 'min-h-8 justify-between px-2.5 py-1.5',
            )}
          >
            <span className="inline-flex items-center gap-2.5">
              <span className="text-[#B4C5FF]">
                <GridIcon />
              </span>
              {!compact ? <span>All modules &amp; tools</span> : null}
            </span>
            {!compact ? <span aria-hidden="true">→</span> : null}
          </a>
        </div>
      </>
    );
  };

  return (
    <div className="flex min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      {/* Persistent Indigo-Violet Gradient Desktop Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'hidden shrink-0 flex-col border-r border-white/10 bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-[#EEF0FF] transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-hidden',
          collapsed ? 'w-[76px]' : 'w-[220px]',
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-white/10',
            collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4',
          )}
        >
          {!collapsed ? (
            <a
              href="/"
              onClick={(event) => {
                event.preventDefault();
                onNavigate('/');
              }}
              className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4C5FF]"
            >
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.5rem] bg-[#004AC6] font-heading text-[14px] font-bold text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.4)]">
                M
              </span>
              <span className="flex flex-col leading-none">
                <span className="font-heading text-[13px] font-semibold tracking-tight text-white">Mana</span>
                <span className="text-[10px] font-semibold text-[#B4C5FF]">Community App</span>
              </span>
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-[0.5rem] p-1.5 text-[#EEF0FF]/80 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4C5FF]"
          >
            <CollapseRailIcon collapsed={collapsed} />
          </button>
        </div>
        {renderSidebarNav(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Portal navigation menu">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-[240px] max-w-[85vw] flex-col border-r border-white/10 bg-gradient-to-b from-[#1E1B4B] via-[#312E81] to-[#4C1D95] text-[#EEF0FF] shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
              <a
                href="/"
                onClick={(event) => {
                  event.preventDefault();
                  onNavigate('/');
                  setMobileOpen(false);
                }}
                className="flex items-center gap-2.5"
              >
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-[0.5rem] bg-[#004AC6] font-heading text-[14px] font-bold text-white shadow-[0_4px_14px_0_rgba(37,99,235,0.4)]">
                  M
                </span>
                <span className="flex flex-col leading-none">
                  <span className="font-heading text-[13px] font-semibold text-white">Mana</span>
                  <span className="text-[10px] font-semibold text-[#B4C5FF]">Community App</span>
                </span>
              </a>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[0.5rem] text-[#EEF0FF] hover:bg-white/10"
              >
                <CloseIcon />
              </button>
            </div>
            {renderSidebarNav(true)}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Stitch Compact Top Header */}
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-[#C3C6D7] bg-[#FAF8FF]/95 px-3 backdrop-blur-md sm:px-5 lg:h-14 lg:gap-4">
          {/* Left: Mobile menu button + Community Context Switcher */}
          <div className="flex min-w-0 items-center gap-2 lg:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.5rem] text-[#131B2E] transition-colors hover:bg-[#F2F3FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6] lg:hidden"
            >
              <MenuIcon />
            </button>

            <div ref={switcherRef} className="relative min-w-0">
              <button
                type="button"
                aria-haspopup="listbox"
                aria-expanded={switcherOpen}
                onClick={() => void toggleSwitcher()}
                className="inline-flex min-h-[36px] max-w-full items-center gap-2 rounded-[0.5rem] border border-[#C3C6D7] bg-[#F2F3FF] px-2.5 py-1 text-left transition-colors hover:bg-[#EAEDFF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#004AC6] lg:min-h-[38px] lg:px-3"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#DBE1FF] text-[#0053DB]">
                  <BuildingIcon size={14} />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-[11px] font-medium leading-tight text-[#131B2E]">
                    {unitLabel ? (
                      <>
                        <span className="sm:hidden">{unitLabel}</span>
                        <span className="hidden sm:inline">{communityName}</span>
                      </>
                    ) : (
                      communityName
                    )}
                  </span>
                  {unitLabel ? (
                    <span className="hidden truncate text-[10px] leading-tight text-[#434655] sm:block">
                      {unitLabel}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 text-[#434655]">
                  <ChevronDownIcon rotated={switcherOpen} size={14} />
                </span>
              </button>

              {switcherOpen ? (
                <div
                  role="listbox"
                  aria-label="Your communities"
                  className="absolute left-0 z-40 mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--border)] bg-[var(--card)] p-2 shadow-lg"
                >
                  <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                    Your Communities
                  </div>
                  {communitiesLoading ? (
                    <p className="px-3 py-3 text-xs text-[var(--muted-foreground)]">Loading memberships…</p>
                  ) : switchError ? (
                    <p className="px-3 py-2 text-xs text-red-700">{switchError}</p>
                  ) : communities && communities.length > 0 ? (
                    <div className="space-y-1">
                      {communities.map((c) => {
                        const active = c.communityId === communityId;
                        return (
                          <button
                            key={c.communityId}
                            type="button"
                            role="option"
                            aria-selected={active}
                            disabled={switchingId !== null}
                            onClick={() => void handleCommunitySwitch(c.communityId)}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition-colors',
                              active
                                ? 'bg-[var(--mana-accent-soft)] text-[var(--accent-foreground)]'
                                : 'text-[var(--foreground)] hover:bg-[var(--muted)]',
                            )}
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">
                                {c.communityName || `Community #${c.communityId}`}
                              </div>
                              <div className="truncate text-[11px] text-[var(--muted-foreground)]">
                                {c.roles.length ? c.roles.join(', ') : 'Resident'}
                              </div>
                            </div>
                            {active ? (
                              <span className="shrink-0 text-[var(--primary)]">
                                <CheckIcon />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="px-3 py-2 text-xs text-[var(--muted-foreground)]">{communityName}</p>
                  )}
                  <div className="mt-1.5 border-t border-[var(--border)] pt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSwitcherOpen(false);
                        onNavigate('/my-mana');
                      }}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-[var(--primary)] hover:bg-[var(--muted)]"
                    >
                      <span>Manage workspaces in My Mana</span>
                      <span aria-hidden="true">→</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>

          {/* Center: Global Destination Search (Desktop) */}
          <div ref={searchRef} className="relative hidden max-w-md flex-1 md:flex">
            <label className="relative flex w-full items-center">
              <span className="sr-only">Search Mana destinations</span>
              <span className="pointer-events-none absolute left-3 text-[#434655]">
                <SearchIcon size={15} />
              </span>
              <input
                ref={desktopSearchInputRef}
                type="search"
                value={destQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setDestQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search modules, events, or bookings..."
                className="h-9 w-full rounded-[0.5rem] border border-[#C3C6D7] bg-[#F2F3FF] pl-9 pr-12 text-[11px] text-[#131B2E] placeholder:text-[#434655] outline-none transition-colors focus:border-[#004AC6] focus:bg-white focus:ring-2 focus:ring-[#004AC6]/15"
              />
              <span className="pointer-events-none absolute right-2.5 rounded border border-[#C3C6D7] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#434655]">
                ⌘K
              </span>
            </label>

            {searchOpen ? (
              <div
                role="listbox"
                aria-label="Destination search results"
                className="absolute left-0 right-0 top-full z-40 mt-2 max-h-80 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-xl"
              >
                {searchableItems.length === 0 ? (
                  <p className="px-3 py-4 text-center text-xs text-[var(--muted-foreground)]">
                    No matching modules or destinations.
                  </p>
                ) : (
                  searchableItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      onClick={() => {
                        setSearchOpen(false);
                        setDestQuery('');
                        onNavigate(item.href);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                        item.disabled
                          ? 'cursor-not-allowed opacity-45'
                          : 'hover:bg-[var(--muted)]',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="text-[var(--primary)]">
                          <NavIcon itemId={item.id} />
                        </span>
                        <span className="truncate font-medium text-[var(--foreground)]">{item.label}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">{item.groupTitle}</span>
                    </button>
                  ))
                )}
              </div>
            ) : null}
          </div>

          {/* Right Controls: Mobile Search + Gate & Medical SOS + Announcements/Notifications + Account */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(true);
                setTimeout(() => mobileSearchInputRef.current?.focus(), 0);
              }}
              aria-label="Search modules"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] md:hidden"
            >
              <SearchIcon size={19} />
            </button>

            <a
              href="/health-safety"
              onClick={(event) => {
                event.preventDefault();
                onNavigate('/health-safety');
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#BA1A1A]/20 bg-[#FFDAD6] px-2.5 py-1 text-xs font-semibold text-[#93000A] transition-opacity hover:opacity-90 sm:min-h-[40px] sm:px-3"
            >
              <SosIcon />
              <span className="sm:hidden">SOS</span>
              <span className="hidden sm:inline">Gate &amp; Medical SOS</span>
            </a>

            <button
              type="button"
              onClick={() => onNavigate('/notices')}
              aria-label="Announcements and notifications"
              title="Announcements"
              className="relative inline-flex h-11 w-11 items-center justify-center rounded-lg border border-transparent text-[var(--foreground)] transition-colors hover:bg-[var(--muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:border-[var(--border)] sm:bg-[var(--card)]"
            >
              <BellIcon />
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#2563EB] ring-2 ring-white" aria-hidden="true" />
            </button>

            {userMenu}
          </div>
        </header>

        {/* Mobile Destination Search Sheet */}
        {mobileSearchOpen ? (
          <div className="fixed inset-0 z-50 bg-slate-900/40 p-3 backdrop-blur-xs md:hidden" role="dialog" aria-modal="true" aria-label="Search destinations">
            <div className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-2xl">
              <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2">
                <span className="text-[var(--muted-foreground)]">
                  <SearchIcon size={18} />
                </span>
                <input
                  ref={mobileSearchInputRef}
                  type="search"
                  value={destQuery}
                  onChange={(e) => setDestQuery(e.target.value)}
                  placeholder="Search modules, events, or bookings..."
                  className="h-10 flex-1 bg-transparent text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen(false)}
                  aria-label="Close search"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
                >
                  <CloseIcon />
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-1.5">
                {searchableItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => {
                      setMobileSearchOpen(false);
                      setDestQuery('');
                      onNavigate(item.href);
                    }}
                    className={cn(
                      'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm',
                      item.disabled ? 'opacity-45' : 'hover:bg-[var(--muted)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="text-[var(--primary)]">
                        <NavIcon itemId={item.id} />
                      </span>
                      <span className="truncate font-medium text-[var(--foreground)]">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">{item.groupTitle}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-7xl flex-1 px-3 pt-2 pb-20 sm:px-4 lg:px-4 lg:pt-3 lg:pb-4">
          {children}
        </main>
      </div>
    </div>
  );
}
