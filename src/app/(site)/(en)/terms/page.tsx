import { Terms } from '@/components/site/Terms';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('terms', 'en');

export default function Page() {
  return <Terms lang="en" />;
}
