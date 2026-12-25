import { Privacy } from '@/components/site/Privacy';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('privacy', 'id');

export default function Page() {
  return <Privacy lang="id" />;
}
