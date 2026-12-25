import type { Metadata } from 'next';
import '../globals.css';

export const metadata: Metadata = {
  title: 'QuickPic',
  description: 'Photobooths for events and venues.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="antialiased">
      <body className="bg-paper text-ink font-display">{children}</body>
    </html>
  );
}
