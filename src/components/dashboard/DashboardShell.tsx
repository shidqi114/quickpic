'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Images,
  Camera,
  Frame,
  SlidersHorizontal,
  Ticket,
  Users,
  Share2,
  ShieldCheck,
  Settings,
  Megaphone,
  Wallet,
  BarChart3,
  FileSpreadsheet,
  Link2,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { demoSignIn, isFirebaseConfigured, signOutUser, subscribeToAuth, type UserProfile } from '@/lib/firebase';
import { canOpen, dashRole, navFor, navKeyOf, type NavKey } from '@/lib/dashboard/access';
import { useDashT } from '@/lib/dashStrings';
import { setOperatorLang } from '@/lib/operatorLang';
import { dashboardHref, DASHBOARD_PATH } from '@/lib/routes';
import { listRoles } from '@/lib/dashboard/rolesRepo';
import { pagesOf } from '@/lib/dashboard/roles';
import { SignInForm } from './SignInForm';

const ICONS: Record<NavKey, LucideIcon> = {
  home: LayoutDashboard,
  gallery: Images,
  photobox: Camera,
  frames: Frame,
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

/** Sign-in gate and sidebar for every /dashboard page. */
export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { t, lang } = useDashT();
  const pathname = usePathname() || DASHBOARD_PATH;
  const [user, setUser] = useState<UserProfile | null | undefined>(undefined);
  const [pages, setPages] = useState<NavKey[] | undefined>(undefined);

  useEffect(() => {
    // Without Firebase (local dev, offline demo) the demo owner signs in.
    if (!isFirebaseConfigured) {
      setUser(demoSignIn('owner@quickpic.local', 'Owner'));
      return;
    }
    return subscribeToAuth(setUser);
  }, []);

  // Staff and custom roles open the pages their role lists.
  useEffect(() => {
    if (!user?.ownerId || !user.role || user.role === 'admin') return;
    let live = true;
    void listRoles(user.ownerId).then((rs) => live && setPages(pagesOf(rs, user.role)));
    return () => {
      live = false;
    };
  }, [user]);

  if (user === undefined) return <main className="min-h-screen bg-paper" />;
  if (user === null) return <SignInForm onSignedIn={setUser} />;

  const role = dashRole(user);
  const signOut = async () => {
    await signOutUser();
    setUser(null);
  };

  if (!role) {
    return (
      <main className="min-h-screen bg-paper text-ink font-display grid place-items-center px-5">
        <div className="grid gap-4 max-w-sm">
          <p className="text-[18px]">{t('auth.noAccess')}</p>
          <button type="button" onClick={() => void signOut()} className="h-12 rounded border border-paper-control text-[16px] cursor-pointer hover:bg-paper-surface">
            {t('auth.signOut')}
          </button>
        </div>
      </main>
    );
  }

  if (role === 'custom' && !pages) return <main className="min-h-screen bg-paper" />;
  const active = navKeyOf(pathname, DASHBOARD_PATH);
  const items = navFor(role, pages);

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden bg-paper text-ink font-display md:grid md:grid-cols-[200px_1fr] lg:grid-cols-[232px_1fr]">
      <aside className="sticky top-0 z-10 bg-paper md:static md:z-auto md:h-screen md:min-h-0 border-b md:border-b-0 md:border-r border-paper-line flex md:flex-col">
        <p className="hidden md:block px-6 pt-7 pb-6 text-[20px] font-semibold tracking-[-0.01em]">QuickPic</p>
        <nav className="flex md:flex-col gap-1 px-3 py-2 md:py-0 overflow-x-auto md:overflow-x-visible md:overflow-y-auto md:min-h-0 md:overscroll-contain flex-1 [scrollbar-width:thin] [scrollbar-color:var(--color-paper-control)_transparent]">
          {items.map(({ key, path, group }, i) => {
            const Icon = ICONS[key];
            const on = key === active;
            const heading = group !== items[i - 1]?.group && (group === 'finance' || group === 'ops' || group === 'setup');
            return (
              <React.Fragment key={key}>
                {heading && <p className="hidden md:block px-3 pt-5 pb-1 text-[13px] uppercase tracking-wide text-muted">{t(`nav.group.${group}`)}</p>}
                <Link
                  href={dashboardHref(path)}
                  aria-current={on ? 'page' : undefined}
                  className={`h-11 px-3 rounded inline-flex items-center gap-3 text-[16px] whitespace-nowrap ${
                    on ? 'bg-ink text-paper' : 'text-ink hover:bg-paper-surface'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {t(`nav.${key}`)}
                </Link>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="hidden md:grid gap-3 px-6 py-6 border-t border-paper-line">
          <p className="text-[14px] text-muted truncate" title={user.email}>{user.email}</p>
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
              onClick={() => void signOut()}
              aria-label={t('auth.signOut')}
              title={t('auth.signOut')}
              className="ml-auto w-9 h-9 rounded border border-paper-control grid place-items-center cursor-pointer hover:bg-paper-surface"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 md:h-screen md:overflow-y-auto md:overscroll-contain [scrollbar-width:thin] [scrollbar-color:var(--color-paper-control)_transparent]">
        <div className="max-w-7xl mx-auto px-5 md:px-6 lg:px-10 py-8">
          {canOpen(role, pathname, DASHBOARD_PATH, pages) ? children : <p className="text-[18px]">{t('auth.pageDenied')}</p>}
        </div>
      </main>
    </div>
  );
}
