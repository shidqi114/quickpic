import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { rootTarget } from '@/lib/routes';

export default async function RootPage() {
  redirect(rootTarget((await headers()).get('user-agent')));
}
