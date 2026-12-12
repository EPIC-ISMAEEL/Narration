import Link from 'next/link';
import { Users, FolderKanban } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project } from '@/lib/models';
import { ser, cn } from '@/lib/utils';
import { PageHeader, Card, Empty } from '@/components/ui';
import Chat from '@/components/Chat';

export default async function Messages({ searchParams }) {
  const user = await requireUser();
  await db();
  const sp = await searchParams;
  const filter = user.role === 'admin' ? {} : user.role === 'leader' ? { leader: user._id } : { members: user._id };
  const projects = ser(await Project.find(filter).select('code title').lean());
  const mgmt = user.role !== 'member';
  const sel = sp?.c || (mgmt ? 'management' : projects[0]?._id);
  const current = sel === 'management' ? null : projects.find((p) => p._id === sel);
  const items = [...(mgmt ? [{ id: 'management', icon: Users, title: 'Management group', sub: 'Admin and project leaders' }] : []), ...projects.map((p) => ({ id: p._id, icon: FolderKanban, title: p.title, sub: p.code }))];
  return (
    <>
      <PageHeader title="Messages" sub="Management group and project teams. Task discussions live inside each task." />
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card className="h-fit !p-2">
          {items.length === 0 && <Empty>No conversations yet.</Empty>}
          {items.map((i) => (
            <Link key={i.id} href={`?c=${i.id}`} className={cn('flex items-center gap-3 rounded-2xl p-3', sel === i.id ? 'bg-ink text-white' : 'hover:bg-black/5')}>
              <i.icon size={18} /><span className="min-w-0"><span className="block truncate text-sm font-medium">{i.title}</span><span className={cn('block truncate text-xs', sel === i.id ? 'text-white/55' : 'text-black/45')}>{i.sub}</span></span>
            </Link>))}
        </Card>
        {sel === 'management' && mgmt ? <Chat scope="management" user={user} title="Management group" /> : current ? <Chat scope="project" refId={current._id} user={user} title={current.title} /> : <Empty>Pick a conversation.</Empty>}
      </div>
    </>
  );
}
