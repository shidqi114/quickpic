import type { Metadata } from 'next';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

/** The shell writes the title: it depends on the page, the language and who is signed in. */
export const metadata: Metadata = { title: null };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
