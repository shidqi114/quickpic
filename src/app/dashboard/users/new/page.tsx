'use client';

import { useSearchParams } from 'next/navigation';
import { UserEditor } from '@/components/dashboard/UserEditor';

export default function NewUserPage() {
  return <UserEditor role={useSearchParams().get('role')} />;
}
