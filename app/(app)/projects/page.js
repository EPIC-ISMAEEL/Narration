import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project, Task } from '@/lib/models';
import { ser, fmt, pct, statusTone, deadlineState } from '@/lib/utils';
import { PageHeader, Card, Badge, Bar, LinkBtn, Empty } from '@/components/ui';

export default async function Projects() {
  const user = await requireUser();
  await db();
  const filter = user.role === 'admin' ? {} : user.role === 'leader' ? { leader: user._id } : { members: user._id };
  const projects = ser(await Project.find(filter).populate('leader', 'name').sort({ createdAt: -1 }).lean());
  const tasks = ser(await Task.find({ project: { $in: projects.map((p) => p._id) } }).select('project status').lean());
  return (
    <>
      <PageHeader title="Projects" sub={user.role === 'admin' ? 'Every project in the company.' : 'Projects you are part of.'}>
        {user.role === 'admin' && <LinkBtn href="/projects/new">New project</LinkBtn>}
      </PageHeader>
      {projects.length === 0 ? <Empty>No projects yet.</Empty> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const pt = tasks.filter((t) => t.project === p._id), done = pt.filter((t) => t.status === 'Approved').length, ds = deadlineState(p);
            return (
              <Link key={p._id} href={`/projects/${p._id}`}>
                <Card className="h-full transition hover:-translate-y-0.5">
                  <div className="flex items-start justify-between gap-2"><div><p className="text-xs text-black/45">{p.code}</p><p className="text-lg font-semibold leading-snug">{p.title}</p></div><Badge tone={statusTone(p.status)}>{p.status}</Badge></div>
                  <p className="mt-2 line-clamp-2 text-sm text-black/60">{p.description}</p>
                  <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-black/55"><span>{done}/{pt.length} tasks approved</span><span>{pct(done, pt.length)}%</span></div><Bar value={done} max={pt.length || 1} /></div>
                  <div className="mt-4 flex items-center justify-between text-xs text-black/55"><span>Leader: {p.leader?.name}</span><span className="flex items-center gap-2">Due {fmt(p.endDate)} <Badge tone={ds.tone}>{ds.label}</Badge></span></div>
                </Card>
              </Link>);
          })}
        </div>)}
    </>
  );
}
