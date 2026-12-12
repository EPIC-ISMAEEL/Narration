import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { Notification } from '@/lib/models';
import { PageHeader, Card, Empty } from '@/components/ui';
import { ActionForm, Submit } from '@/components/forms';
import { markAllRead } from '../../actions';
import { ser, fmtTime, cn } from '@/lib/utils';

export default async function Notifications() {
  const user = await requireUser();
  const items = ser(await Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(60).lean());
  return (
    <>
      <PageHeader title="Notifications" sub="Assignments, reviews, reminders and messages.">
        <ActionForm action={markAllRead}><Submit variant="light">Mark all as read</Submit></ActionForm>
      </PageHeader>
      <Card className="divide-y divide-black/10 !p-2">
        {items.length === 0 && <Empty>Nothing yet. Updates about your work will land here.</Empty>}
        {items.map((n) => (
          <Link key={n._id} href={n.href || '#'} className="flex items-center justify-between gap-4 rounded-2xl px-3 py-3 hover:bg-black/[.03]">
            <span className="flex items-center gap-3 text-sm"><span className={cn('h-2 w-2 rounded-full', n.read ? 'bg-black/15' : 'bg-live')} />{n.text}</span>
            <span className="shrink-0 text-xs text-black/45">{fmtTime(n.createdAt)}</span>
          </Link>
        ))}
      </Card>
    </>
  );
}
