import { useEffect, useRef, useState } from 'react';
import { cn } from '@manacommunityapp/ui-kit';

export interface ResidentUserMenuProps {
  name: string;
  email?: string | null;
  roleLabel?: string | null;
  contextLabel?: string | null;
  onNavigate: (href: string) => void;
  onLogout: () => void;
  busy?: boolean;
}

function initialsOf(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => Array.from(word)[0]?.toUpperCase())
      .join('') || 'ME'
  );
}

export default function ResidentUserMenu({
  name,
  email,
  roleLabel,
  contextLabel,
  onNavigate,
  onLogout,
  busy = false,
}: ResidentUserMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const displayName = name.trim() || email?.trim() || 'Mana Resident';
  const initials = initialsOf(displayName);
  const roleText = roleLabel?.trim() || 'Resident';

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'inline-flex min-h-[44px] items-center gap-2.5 rounded-lg border border-transparent px-1.5 py-1 text-left transition-colors',
          'hover:border-[var(--border)] hover:bg-[var(--muted)]/80',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:pr-2.5',
        )}
      >
        <span
          aria-hidden="true"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--mana-accent-soft)] text-xs font-semibold text-[var(--accent-foreground)]"
        >
          {initials}
        </span>
        <span className="hidden flex-col sm:flex">
          <span className="max-w-[140px] truncate text-xs font-semibold leading-tight text-[var(--foreground)]">
            {displayName}
          </span>
          <span className="max-w-[140px] truncate text-[11px] leading-tight text-[var(--muted-foreground)]">
            {roleText}
          </span>
        </span>
        <span className="sr-only">{` ${displayName} account menu`}</span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Account menu"
          className="absolute right-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-xl"
        >
          <div className="flex items-center gap-3 border-b border-[var(--border)] bg-[var(--muted)]/50 p-3.5">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--mana-accent-soft)] text-xs font-bold text-[var(--accent-foreground)]"
            >
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--foreground)]">{displayName}</p>
              {email ? <p className="truncate text-xs text-[var(--muted-foreground)]">{email}</p> : null}
              <span className="mt-1 inline-block rounded-full bg-[var(--mana-accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--primary)]">
                {roleText}
              </span>
            </div>
          </div>

          {contextLabel ? (
            <div className="border-b border-[var(--border)] px-3.5 py-2 text-xs text-[var(--muted-foreground)]">
              {contextLabel}
            </div>
          ) : null}

          <div className="p-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('/my-mana');
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
            >
              My Mana &amp; Profile
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate('/settings/notifications');
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
            >
              Notification preferences
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-50"
            >
              {busy ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
