import { Terms } from '@/components/site/Terms';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('terms', 'id');

export default function Page() {
  return <Terms lang="id" />;
}
