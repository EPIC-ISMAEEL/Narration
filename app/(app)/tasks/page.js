import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project, Task } from '@/lib/models';
import { ser, fmt, statusTone, deadlineState } from '@/lib/utils';
import { PageHeader, Card, Badge, Bar, Empty, LinkBtn } from '@/components/ui';

export default async function Tasks({ searchParams }) {
  const user = await requireUser();
  await db();
  const sp = await searchParams;
  let filter = { assignee: user._id };
  if (user.role !== 'member') {
    const pids = (await Project.find(user.role === 'admin' ? {} : { leader: user._id }).select('_id').lean()).map((p) => p._id);
    filter = { project: { $in: pids } };
  }
  const all = ser(await Task.find(filter).populate('assignee', 'name').populate('project', 'code title').sort({ deadline: 1 }).lean());
  const view = sp?.view || 'open';
  const tasks = all.filter((t) => (view === 'done' ? t.status === 'Approved' : view === 'review' ? t.status === 'Submitted' : t.status !== 'Approved'));
  const tabs = [['open', 'Open'], ['review', 'Awaiting review'], ['done', 'Approved']];
  return (
    <>
      <PageHeader title="Tasks" sub={user.role === 'member' ? 'Everything assigned to you.' : 'Tasks across your projects.'}>
        {user.role === 'leader' && <LinkBtn href="/tasks/new">New task</LinkBtn>}
        <div className="flex gap-1 rounded-full bg-white p-1">{tabs.map(([k, l]) => <Link key={k} href={`?view=${k}`} className={`rounded-full px-4 py-1.5 text-sm ${view === k ? 'bg-ink text-white' : 'text-black/60'}`}>{l} <span className="opacity-60">{all.filter((t) => (k === 'done' ? t.status === 'Approved' : k === 'review' ? t.status === 'Submitted' : t.status !== 'Approved')).length}</span></Link>)}</div>
      </PageHeader>
      {tasks.length === 0 ? <Empty>Nothing here.</Empty> : (
        <div className="grid gap-3 md:grid-cols-2">
          {tasks.map((t) => { const s = deadlineState(t); return (
            <Link key={t._id} href={`/tasks/${t._id}`}>
              <Card className="h-full">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="text-xs text-black/45">{t.code} · {t.project?.title}</p><p className="truncate font-medium">{t.title}</p></div><Badge tone={statusTone(t.status)}>{t.status}</Badge></div>
                <div className="mt-3"><Bar value={t.progress} /></div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-black/55"><span>{user.role !== 'member' ? `${t.assignee?.name} · ` : ''}{t.estimatedHours}h · {t.priority}</span><span className="flex items-center gap-2">Due {fmt(t.deadline)}<Badge tone={s.tone}>{s.label}</Badge></span></div>
              </Card>
            </Link>); })}
        </div>)}
    </>
  );
}
