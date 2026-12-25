import { Features } from '@/components/site/Features';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('features', 'id');

export default function Page() {
  return <Features lang="id" />;
}
