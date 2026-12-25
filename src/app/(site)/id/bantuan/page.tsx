import { Help } from '@/components/site/Help';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('help', 'id');

export default function Page() {
  return <Help lang="id" />;
}
