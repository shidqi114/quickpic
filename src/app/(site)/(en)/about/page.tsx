import { About } from '@/components/site/About';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('about', 'en');

export default function Page() {
  return <About lang="en" />;
}
