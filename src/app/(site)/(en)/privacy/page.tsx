import { Privacy } from '@/components/site/Privacy';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('privacy', 'en');

export default function Page() {
  return <Privacy lang="en" />;
}
