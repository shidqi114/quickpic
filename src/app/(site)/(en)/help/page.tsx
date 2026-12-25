import { Help } from '@/components/site/Help';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('help', 'en');

export default function Page() {
  return <Help lang="en" />;
}
