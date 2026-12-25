import { Home } from '@/components/site/Home';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('home', 'id');

export default function Page() {
  return <Home lang="id" />;
}
