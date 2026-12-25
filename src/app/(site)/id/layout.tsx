import { SiteHtml } from '@/components/site/SiteHtml';
import { siteMeta } from '@/lib/site/meta';

export const metadata = siteMeta;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteHtml lang="id">{children}</SiteHtml>;
}
