'use client';

import { use } from 'react';
import { UserEditor } from '@/components/dashboard/UserEditor';

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <UserEditor userId={decodeURIComponent(id)} />;
}
