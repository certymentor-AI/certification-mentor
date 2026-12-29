'use client';
import { LogOut, Moon, Sun, X } from 'lucide-react';
import { useEffect } from 'react';
import { useAuth, useNav, useTheme } from '@payloadcms/ui';
import { usePathname, useSearchParams } from 'next/navigation';
import { Icon, Mark } from './Icons';
import { AppearanceSettings } from './AppearanceSettings';

const groups = [
  [
    ['Overview', 'Dashboard', ''],
    ['Reviews', 'Review queue', '?queue=1'],
  ],
  [
    ['Certifications', 'Certifications', 'certifications'],
    ['Domains', 'Domains', 'domains'],
    ['Topics', 'Topics', 'topics'],
  ],
  [
    ['Questions', 'Question bank', 'questions'],
    ['Materials', 'Study materials', 'study-materials'],
    ['Media', 'Media library', 'media'],
  ],
  [
    ['Pages', 'Landing pages', 'landing-pages'],
    ['Users', 'Users', 'users'],
    ['Policies', 'Approval policies', 'approval-policies'],
    ['Audit', 'Audit log', 'audit-events'],
  ],
] as const;
export function Navigation() {
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const dark = theme === 'dark';
  const modeLabel = dark ? 'Switch to light mode' : 'Switch to dark mode';
  const { navOpen, navRef, hydrated, setNavOpen } = useNav();
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1100px)');
    const open = () => {
      if (desktop.matches && hydrated && !navOpen) setNavOpen(true);
    };
    open();
    desktop.addEventListener('change', open);
    return () => desktop.removeEventListener('change', open);
  }, [hydrated, navOpen, setNavOpen]);
  const path = usePathname();
  const queue = useSearchParams().get('queue');
  return (
    <aside
      className={
        'nav cm-nav ' +
        (navOpen ? 'nav--nav-open ' : '') +
        (hydrated ? 'nav--nav-hydrated' : '')
      }
      inert={!navOpen}
    >
      <div className="nav__scroll" ref={navRef}>
        <div className="cm-links">
          <a href="/admin" className="cm-brand">
            <Mark />
            CertyMentor
          </a>
          <button
            className="cm-close"
            aria-label="Close navigation"
            onClick={() => setNavOpen(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
          {groups.map((group, index) => (
            <div key={index}>
              {index > 0 && (
                <small>
                  {['', 'Curriculum', 'Content', 'Workspace'][index]}
                </small>
              )}
              {group.map(([name, label, slug]) => {
                if (
                  ['Users', 'Policies', 'Audit'].includes(name) &&
                  user?.role !== 'admin'
                )
                  return null;
                if (user?.role === 'support' && name !== 'Overview')
                  return null;
                const href =
                  slug && !slug.startsWith('?')
                    ? '/admin/collections/' + slug
                    : '/admin' + slug;
                const active =
                  index === 0
                    ? path === '/admin' &&
                      Boolean(queue) === (name === 'Reviews')
                    : path.startsWith(href);
                return (
                  <a
                    key={name}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon name={name} />
                    {label}
                  </a>
                );
              })}
            </div>
          ))}
          <footer>
            <a href="/admin/account" aria-label="My account">
              <span>{user?.email?.[0]?.toUpperCase()}</span>
              {user?.role === 'author' ? 'Editor' : user?.role}
            </a>
            <AppearanceSettings />
            <button
              type="button"
              aria-label={modeLabel}
              title={modeLabel}
              onClick={() => setTheme(dark ? 'light' : 'dark')}
            >
              {dark ? (
                <Sun size={19} aria-hidden="true" />
              ) : (
                <Moon size={19} aria-hidden="true" />
              )}
            </button>
            <a href="/admin/logout" aria-label="Sign out" title="Sign out">
              <LogOut size={18} aria-hidden="true" />
            </a>
          </footer>
        </div>
      </div>
    </aside>
  );
}
