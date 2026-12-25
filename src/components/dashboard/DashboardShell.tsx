'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { signOutUser, subscribeToAuth, type Account as SignedIn } from '@/lib/account';
import { checkClock } from '@/lib/clock';
import { canOpen, dashRole, navFor, navKeyOf, type NavKey } from '@/lib/dashboard/access';
import { pagesOf } from '@/lib/dashboard/roles';
import { listRoles } from '@/lib/dashboard/rolesRepo';
import { useEvery, useLoad } from '@/lib/dashboard/useLoad';
import { useDashT } from '@/lib/dashStrings';
import { setOperatorLang } from '@/lib/operatorLang';
import { dashboardHref, DASHBOARD_PATH } from '@/lib/routes';
import type { UserProfile } from '@/types/photobooth';
import { DashLink, DashProvider } from './DashContext';
import { FeedbackProvider } from './Feedback';
import { InviteQuestion } from './InviteQuestion';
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
  const [user, setUser] = useState<SignedIn | null | undefined>(undefined);
  useEffect(() => subscribeToAuth(setUser), []);
  useEffect(() => void checkClock(), []);
  useEvery(60 * 60_000, () => void checkClock());

  if (!user)
    return (
      <>
        <title>QuickPic</title>
        {user === null ? <SignInForm onSignedIn={setUser} /> : <main className="min-h-dvh" />}
      </>
    );
  const signOut = () => void signOutUser().then(() => setUser(null));
  const invite = user.invites?.[0];
  return (
    <FeedbackProvider>
      {invite ? (
        <InviteQuestion key={invite.id} user={user} invite={invite} onAnswered={setUser} signOut={signOut} />
      ) : (
        <Shell user={user} signOut={signOut}>
          {children}
        </Shell>
      )}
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

  // On a low screen the menu scrolls, and the page it is on stays in sight.
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [active, menu, items]);

  const title = <title>{active ? `${t(`nav.${active}`)} · QuickPic` : 'QuickPic'}</title>;
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  if (!role || (role === 'custom' && !pages?.length)) {
    const waiting = role === 'custom' && roles.data === undefined;
    return (
      <main className="min-h-dvh grid place-items-center px-5">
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
        <div className="min-h-dvh md:h-dvh md:overflow-hidden md:grid md:grid-cols-[var(--menu)_1fr] [--menu:200px] lg:[--menu:232px]">
          <header className="md:hidden sticky top-0 z-20 h-14 px-5 flex items-center justify-between bg-accent text-white">
            <Brand />
            <button type="button" onClick={() => setMenu(true)} aria-label={t('common.menu')} aria-expanded={menu} className={`${onBlue} -mr-2`}>
              <Menu className="w-6 h-6" />
            </button>
          </header>
          <aside
            onKeyDown={(e) => {
              if (e.key === 'Escape') setMenu(false);
            }}
            className={`${menu ? 'fixed inset-0 z-30 flex' : 'hidden'} md:static md:z-auto md:flex flex-col md:h-dvh min-h-0 bg-accent text-white [scrollbar-color:rgb(255_255_255/0.4)_transparent]`}
          >
            <div className="h-14 md:h-auto px-5 md:px-6 md:pt-5 md:pb-4 shrink-0 flex items-center justify-between">
              <Brand />
              <button type="button" onClick={() => setMenu(false)} aria-label={t('common.close')} className={`${onBlue} -mr-2 md:hidden`}>
                <X className="w-6 h-6" />
              </button>
            </div>
            <nav className="flex flex-col px-3 overflow-y-auto min-h-0 overscroll-contain flex-1">
              {items.map(({ key, path, group }, i) => {
                const Icon = ICONS[key];
                const on = key === active;
                const starts = i > 0 && group !== items[i - 1].group;
                return (
                  <React.Fragment key={key}>
                    {starts && <p className="px-3 pt-3 pb-1 text-[13px] leading-4 text-white/80">{group === 'finance' || group === 'ops' || group === 'setup' ? t(`nav.group.${group}`) : null}</p>}
                    <DashLink
                      href={dashboardHref(path)}
                      ref={on ? current : undefined}
                      aria-current={on ? 'page' : undefined}
                      onClick={() => setMenu(false)}
                      className={`h-11 md:h-9 px-3 shrink-0 rounded-xl flex items-center gap-3 text-[17px] md:text-[15px] font-medium whitespace-nowrap ${on ? 'bg-white text-ink' : 'hover:bg-white/15'}`}
                    >
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${on ? 'text-accent' : ''}`} />
                      {t(`nav.${key}`)}
                    </DashLink>
                  </React.Fragment>
                );
              })}
            </nav>
            <Account email={user.email} signOut={signOut} />
          </aside>
          <main className="min-w-0 md:h-dvh md:overflow-y-auto md:overscroll-contain">
            <div className="max-w-7xl mx-auto px-5 md:px-6 lg:px-10 pt-7 pb-28">{page}</div>
          </main>
        </div>
      )}
    </DashProvider>
  );
}

/** Icon buttons on the blue menu. */
const onBlue = 'w-10 h-10 shrink-0 rounded-xl grid place-items-center cursor-pointer hover:bg-white/15';

const Brand = () => <p className="poster text-[30px]">QuickPic</p>;

function Account({ email, signOut }: { email: string; signOut: () => void }) {
  const { t, lang } = useDashT();
  return (
    <div className="shrink-0 px-6 pt-3 pb-4 grid gap-1.5">
      <p className="text-[13px] text-white/80 truncate" title={email}>
        {email}
      </p>
      <div className="flex items-center justify-between">
        <div className="p-0.5 rounded-lg bg-white/15 flex text-[13px] font-medium">
          {(['en', 'id'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setOperatorLang(l)}
              aria-pressed={lang === l}
              className={`h-8 w-10 rounded-md uppercase cursor-pointer ${lang === l ? 'bg-white text-ink' : 'hover:bg-white/15'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <button type="button" onClick={signOut} aria-label={t('auth.signOut')} title={t('auth.signOut')} className={`${onBlue} -mr-2`}>
          <LogOut className="w-[18px] h-[18px]" />
        </button>
      </div>
    </div>
  );
}
