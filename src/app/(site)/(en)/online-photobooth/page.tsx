import { OnlinePhotobooth } from '@/components/site/OnlinePhotobooth';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('online', 'en');

export default function Page() {
  return <OnlinePhotobooth lang="en" />;
}
