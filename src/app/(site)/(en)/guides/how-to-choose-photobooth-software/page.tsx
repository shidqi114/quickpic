import { ChooseGuide } from '@/components/site/ChooseGuide';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('choose', 'en');

export default function Page() {
  return <ChooseGuide lang="en" />;
}
