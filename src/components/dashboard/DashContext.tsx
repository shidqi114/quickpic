'use client';

import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { DashRole, NavKey } from '@/lib/dashboard/access';
import { useDashT } from '@/lib/dashStrings';
import type { UserProfile } from '@/types/photobooth';
import { useFeedback } from './Feedback';

interface Dash {
  user: UserProfile;
  /** Whose booths, frames and sales this is. For an Owner, their own id. */
  ownerId: string;
  role: DashRole;
  /** The Owner and admins: they change Users, PINs and Roles. */
  manages: boolean;
  /** Whether this person may open a page. */
  can: (page: NavKey) => boolean;
}

/** `unsavedRef` counts the forms on the page with unsaved changes. */
const Context = createContext<(Dash & { unsavedRef: React.RefObject<number> }) | null>(null);

function useDashContext() {
  const value = useContext(Context);
  if (!value) throw new Error('useDash needs DashProvider');
  return value;
}

export function DashProvider({ user, role, can, children }: Omit<Dash, 'ownerId' | 'manages'> & { children: React.ReactNode }) {
  const unsavedRef = useRef(0);
  const value = useMemo(() => ({ user, ownerId: user.ownerId || user.uid, role, manages: role === 'owner' || role === 'admin', can, unsavedRef }), [user, role, can]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Who is signed in to the dashboard, and what they may open. */
export const useDash = (): Dash => useDashContext();

/** Asks before leaving the page while there are unsaved changes. */
export function useUnsaved(dirty: boolean) {
  const { unsavedRef } = useDashContext();
  useEffect(() => {
    if (!dirty) return;
    unsavedRef.current += 1;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stay);
    return () => {
      unsavedRef.current -= 1;
      window.removeEventListener('beforeunload', stay);
    };
  }, [dirty, unsavedRef]);
}

/** A link inside the dashboard. It asks first when the page has unsaved changes. */
export function DashLink({ href, ...rest }: Omit<React.ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const { unsavedRef } = useDashContext();
  const { ask } = useFeedback();
  const { t } = useDashT();
  const router = useRouter();
  const onNavigate = (e: { preventDefault: () => void }) => {
    if (!unsavedRef.current) return;
    e.preventDefault();
    void ask({ text: t('common.unsaved'), action: t('common.leave') }).then((ok) => ok && router.push(href));
  };
  return <Link href={href} onNavigate={onNavigate} {...rest} />;
}
