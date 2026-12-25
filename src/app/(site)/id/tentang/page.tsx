import { About } from '@/components/site/About';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('about', 'id');

export default function Page() {
  return <About lang="id" />;
}
