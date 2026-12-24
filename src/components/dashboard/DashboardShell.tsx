'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Camera,
  FileSpreadsheet,
  Frame as FrameIcon,
  Images,
  LayoutDashboard,
  Link2,
  LogOut,
  Megaphone,
  Menu,
  Settings,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Ticket,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { signOutUser, subscribeToAuth } from '@/lib/account';
import { canOpen, dashRole, navFor, navKeyOf, type NavKey } from '@/lib/dashboard/access';
import { pagesOf } from '@/lib/dashboard/roles';
import { listRoles } from '@/lib/dashboard/rolesRepo';
import { useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { setOperatorLang } from '@/lib/operatorLang';
import { dashboardHref, DASHBOARD_PATH } from '@/lib/routes';
import type { UserProfile } from '@/types/photobooth';
import { DashLink, DashProvider } from './DashContext';
import { FeedbackProvider } from './Feedback';
import { SignInForm } from './SignInForm';
import { LoadError, Loading, ui } from './ui';

const ICONS: Record<NavKey, LucideIcon> = {
  home: LayoutDashboard,
  gallery: Images,
  photobox: Camera,
  frames: FrameIcon,
  filters: SlidersHorizontal,
  vouchers: Ticket,
  users: Users,
  sharing: Share2,
  bypass: ShieldCheck,
  settings: Settings,
  updates: Megaphone,
  income: Wallet,
  analytics: BarChart3,
  excel: FileSpreadsheet,
  link: Link2,
};

/** Runs without the sidebar: it is shown on a screen at the venue. */
const VENUE_SCREEN = `${DASHBOARD_PATH}/gallery/live`;

/** The sign-in, the sidebar and the page access for everything under /dashboard. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);
  useEffect(() => subscribeToAuth(setUser), []);

  if (!user)
    return (
      <>
        <title>QuickPic</title>
        {user === null ? <SignInForm onSignedIn={setUser} /> : <main className="min-h-screen" />}
      </>
    );
  return (
    <FeedbackProvider>
      <Shell user={user} signOut={() => void signOutUser().then(() => setUser(null))}>
        {children}
      </Shell>
    </FeedbackProvider>
  );
}

function Shell({ user, signOut, children }: { user: UserProfile; signOut: () => void; children: React.ReactNode }) {
  const { t, lang } = useDashT();
  const router = useRouter();
  const pathname = usePathname() || DASHBOARD_PATH;
  const [menu, setMenu] = useState(false);
  const role = dashRole(user);

  // Staff and custom Roles open the pages listed in their Role.
  const { ownerId, role: roleId } = user;
  const listed = role === 'staff' || role === 'custom';
  const roles = useLoad(useCallback(async () => (listed && ownerId ? pagesOf(await listRoles(ownerId), roleId ?? '') ?? null : null), [listed, ownerId, roleId]));
  const pages = roles.data ?? undefined;

  const items = useMemo(() => navFor(role, pages), [role, pages]);
  const can = useCallback((page: NavKey) => items.some((i) => i.key === page), [items]);
  const active = navKeyOf(pathname, DASHBOARD_PATH);
  const first = items[0]?.path;

  // Someone whose Role has no Dashboard page starts on the first page it has.
  const misplaced = active === 'home' && !can('home') && first !== undefined;
  useEffect(() => {
    if (misplaced) router.replace(dashboardHref(first));
  }, [misplaced, first, router]);

  const title = <title>{active ? `${t(`nav.${active}`)} · QuickPic` : 'QuickPic'}</title>;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  if (!role || (role === 'custom' && !pages?.length)) {
    const waiting = role === 'custom' && roles.data === undefined;
    return (
      <main className="min-h-screen grid place-items-center px-5">
        {title}
        <div className="grid gap-4 max-w-sm justify-items-start">
          {!waiting ? <p className="text-[18px]">{t('auth.noAccess')}</p> : roles.error ? <LoadError of={roles} /> : <Loading />}
          {(!waiting || roles.error) && (
            <button type="button" onClick={signOut} className={ui.ghost}>
              {t('auth.signOut')}
            </button>
          )}
        </div>
      </main>
    );
  }

  const page = canOpen(role, pathname, DASHBOARD_PATH, pages) ? children : misplaced ? null : <p className="text-[18px]">{t('auth.pageDenied')}</p>;

  return (
    <DashProvider user={user} role={role} can={can}>
      {title}
      {pathname === VENUE_SCREEN ? (
        page
      ) : (
        <div className="min-h-screen md:h-screen md:overflow-hidden md:grid md:grid-cols-[200px_1fr] lg:grid-cols-[232px_1fr]">
          <header className="md:hidden sticky top-0 z-20 h-14 px-5 flex items-center justify-between bg-paper border-b border-paper-line">
            <p className="text-[20px] font-semibold tracking-[-0.01em]">QuickPic</p>
            <button type="button" onClick={() => setMenu(true)} aria-label={t('common.menu')} aria-expanded={menu} className={`${ui.icon} -mr-1`}>
              <Menu className="w-5 h-5" />
            </button>
          </header>
          <aside
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMenu(false);
            }}
            className={`${menu ? 'fixed inset-0 z-30 flex' : 'hidden'} md:static md:z-auto md:flex flex-col md:h-screen min-h-0 bg-paper md:border-r border-paper-line`}
          >
            <div className="h-14 md:h-auto px-5 md:px-6 md:pt-7 md:pb-6 shrink-0 flex items-center justify-between">
              <p className="text-[20px] font-semibold tracking-[-0.01em]">QuickPic</p>
              <button type="button" onClick={() => setMenu(false)} aria-label={t('common.close')} className={`${ui.icon} -mr-1 md:hidden`}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex flex-col gap-1 px-3 overflow-y-auto min-h-0 overscroll-contain flex-1">
              {items.map(({ key, path, group }, i) => {
                const Icon = ICONS[key];
                const on = key === active;
                const heading = group !== items[i - 1]?.group && (group === 'finance' || group === 'ops' || group === 'setup');
                return (
                  <React.Fragment key={key}>
                    {heading && <p className="px-3 pt-5 pb-1 text-[13px] uppercase tracking-wide text-muted">{t(`nav.group.${group}`)}</p>}
                    <DashLink
                      href={dashboardHref(path)}
                      aria-current={on ? 'page' : undefined}
                      onClick={() => setMenu(false)}
                      className={`h-11 px-3 shrink-0 rounded inline-flex items-center gap-3 text-[16px] whitespace-nowrap ${on ? 'bg-ink text-paper' : 'text-ink hover:bg-paper-surface'}`}
                    >
                      <Icon className="w-[18px] h-[18px] shrink-0" />
                      {t(`nav.${key}`)}
                    </DashLink>
                  </React.Fragment>
                );
              })}
            </nav>
            <Account email={user.email} signOut={signOut} />
          </aside>
          <main className="min-w-0 md:h-screen md:overflow-y-auto md:overscroll-contain">
            <div className="max-w-7xl mx-auto px-5 md:px-6 lg:px-10 py-8">{page}</div>
          </main>
        </div>
      )}
    </DashProvider>
  );
}

function Account({ email, signOut }: { email: string; signOut: () => void }) {
  const { t, lang } = useDashT();
  return (
    <div className="grid gap-3 px-6 py-6 shrink-0 border-t border-paper-line">
      <p className="text-[14px] text-muted truncate" title={email}>
        {email}
      </p>
      <div className="flex items-center gap-3">
        <div className="flex rounded border border-paper-control overflow-hidden text-[14px]">
          {(['en', 'id'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setOperatorLang(l)}
              aria-pressed={lang === l}
              className={`h-9 w-11 uppercase cursor-pointer ${lang === l ? 'bg-ink text-paper' : 'hover:bg-paper-surface'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={signOut}
          aria-label={t('auth.signOut')}
          title={t('auth.signOut')}
          className="ml-auto w-9 h-9 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
