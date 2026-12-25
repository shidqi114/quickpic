import { EquipmentGuide } from '@/components/site/EquipmentGuide';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('equipment', 'id');

export default function Page() {
  return <EquipmentGuide lang="id" />;
}
