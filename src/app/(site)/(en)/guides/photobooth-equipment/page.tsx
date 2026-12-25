import { EquipmentGuide } from '@/components/site/EquipmentGuide';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('equipment', 'en');

export default function Page() {
  return <EquipmentGuide lang="en" />;
}
