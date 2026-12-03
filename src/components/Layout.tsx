import { NavLink, Outlet } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Icon, cx } from './ui.tsx';
import { api, type ProviderStatus } from '../lib/api.ts';

const NAV = [
  { to: '/', label: 'Today', icon: 'today', end: true },
  { to: '/practice', label: 'Practice', icon: 'mic' },
  { to: '/expressions', label: 'Expressions', icon: 'bookmarks' },
  { to: '/progress', label: 'Progress', icon: 'monitoring' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export function Layout() {
  const [providers, setProviders] = useState<ProviderStatus | null>(null);
  useEffect(() => {
    api.config().then((c) => setProviders(c.providers)).catch(() => undefined);
  }, []);

  return (
    <div className="min-h-screen bg-surface">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-outline-variant bg-surface-low py-6 md:flex">
        <div className="mb-10 flex items-center gap-2 px-6">
          <Logo />
          <span className="text-headline-sm font-semibold tracking-tight">VoxPath</span>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-2" aria-label="Main">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                cx(
                  'flex items-center gap-3 rounded-lg px-4 py-2 text-body font-medium transition-colors',
                  isActive ? 'bg-secondary-container text-on-secondary-container' : 'text-on-surface-variant hover:bg-surface-high hover:text-on-surface',
                )
              }
            >
              <Icon name={n.icon} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        {providers && (
          <div className="mx-4 rounded-lg bg-surface p-3 text-label text-on-surface-variant">
            <div className="flex items-center gap-2 font-medium text-on-surface">
              <span className={cx('h-2 w-2 rounded-full', providers.demo ? 'bg-amber-500' : 'bg-primary-container')} />
              {providers.demo ? 'Demo mode' : 'AI connected'}
            </div>
            <div className="mt-1">{providers.demo ? 'Add GEMINI_API_KEY to .env' : providers.llm.replace('gemini:', 'Gemini · ')}</div>
          </div>
        )}
      </aside>

      {/* Mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-outline-variant bg-surface-low md:hidden" aria-label="Main">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              cx('flex flex-1 flex-col items-center gap-0.5 py-2 text-label-sm', isActive ? 'text-primary' : 'text-on-surface-variant')
            }
          >
            <Icon name={n.icon} size={22} />
            {n.label}
          </NavLink>
        ))}
      </nav>

      <main className="px-4 pb-24 pt-8 md:pb-12 md:pl-68 md:pr-8 lg:pr-12">
        <div className="mx-auto w-full max-w-5xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

function Logo() {
  return (
    <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--c-primary-container)" />
      <path d="M9 10l7 13 7-13" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
