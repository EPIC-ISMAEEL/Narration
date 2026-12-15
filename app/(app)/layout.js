import { Suspense } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import { Avatar } from '@/components/ui';
import { requireUser } from '@/lib/auth';
import { Notification } from '@/lib/models';
import LoadingScreen from '@/components/LoadingScreen';

export const dynamic = 'force-dynamic';

async function AuthenticatedLayout({ children }) {
  const user = await requireUser();
  const unread = await Notification.countDocuments({ user: user._id, read: false });
  return (
    <div className="p-2 md:p-4">
      <div className="mx-auto flex min-h-[calc(100vh-2rem)] max-w-[1500px] flex-col gap-3 rounded-[2.25rem] bg-paper p-2 md:flex-row md:p-3">
        <Sidebar role={user.role} />
        <main className="relative min-w-0 flex-1 p-2 md:p-5">
          <div className="absolute right-2 top-2 z-10 flex items-center gap-2 md:right-5 md:top-5">
            <Link href="/notifications" className="relative rounded-full bg-white p-2.5" aria-label="Notifications">
              <Bell size={18} />{unread > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-[10px] text-white">{unread}</span>}
            </Link>
            <Link href="/profile" className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 text-sm"><Avatar name={user.name} size={32} /><span className="hidden sm:inline">{user.name.split(' ')[0]}</span></Link>
          </div>
          <div className="pt-12 md:pt-0">{children}</div>
        </main>
      </div>
    </div>
  );
}

export default function AppLayout({ children }) {
  return (
    <Suspense fallback={<LoadingScreen variant="auth" />}>
      <AuthenticatedLayout>{children}</AuthenticatedLayout>
    </Suspense>
  );
}
