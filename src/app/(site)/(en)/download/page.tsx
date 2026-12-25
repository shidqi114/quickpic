import { DownloadPage } from '@/components/site/DownloadPage';
import { pageMeta } from '@/lib/site/meta';

export const metadata = pageMeta('download', 'en');

export default function Page() {
  return <DownloadPage lang="en" />;
}
