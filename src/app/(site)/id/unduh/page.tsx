import { DownloadPage } from '@/components/site/DownloadPage';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('download', 'id');

export default function Page() {
  return <DownloadPage lang="id" />;
}
