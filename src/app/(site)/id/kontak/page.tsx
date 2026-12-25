import { Contact } from '@/components/site/Contact';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('contact', 'id');

export default function Page() {
  return <Contact lang="id" />;
}
