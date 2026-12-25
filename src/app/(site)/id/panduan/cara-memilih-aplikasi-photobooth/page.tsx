import { ChooseGuide } from '@/components/site/ChooseGuide';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('choose', 'id');

export default function Page() {
  return <ChooseGuide lang="id" />;
}
