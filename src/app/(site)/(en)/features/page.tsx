import { Features } from '@/components/site/Features';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('features', 'en');

export default function Page() {
  return <Features lang="en" />;
}
