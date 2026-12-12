import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project, Task, User, Appraisal } from '@/lib/models';
import { ser, fmt, pct, avgScore, deadlineState, statusTone } from '@/lib/utils';
import { PageHeader, Card, Badge, Bar, Field, Empty } from '@/components/ui';
import { StatCard } from '@/components/widgets';
import { FolderKanban, CheckSquare, AlertTriangle, Users } from 'lucide-react';

const Table = ({ head, children }) => (
  <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs text-black/45"><tr>{head.map((h) => <th key={h} className="p-2.5">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);
const Td = ({ children, c = '' }) => <td className={`border-t border-black/10 p-2.5 ${c}`}>{children}</td>;

export default async function Reports({ searchParams }) {
  const user = await requireUser(['admin', 'leader']);
  await db();
  const f = await searchParams;
  const from = f?.from ? new Date(f.from) : null, to = f?.to ? new Date(f.to + 'T23:59:59Z') : null;
  const inRange = (d) => (!from || new Date(d) >= from) && (!to || new Date(d) <= to);

  const allProjects = ser(await Project.find(user.role === 'admin' ? {} : { leader: user._id }).populate('leader', 'name').lean());
  const projects = allProjects.filter((p) => (!f?.project || p._id === f.project) && inRange(p.endDate));
  const pids = projects.map((p) => p._id);
  const people = ser(await User.find({ active: true, role: { $ne: 'admin' } }).lean());
  const departments = [...new Set(people.map((p) => p.department).filter(Boolean))];
  const scoped = people.filter((p) => (!f?.department || p.department === f.department) && (!f?.employee || p._id === f.employee));
  const tasks = ser(await Task.find({ project: { $in: pids } }).populate('project', 'code').lean()).filter((t) => scoped.some((p) => p._id === t.assignee) && inRange(t.deadline));
  const apps = ser(await Appraisal.find({ status: 'Finalized', employee: { $in: scoped.map((p) => p._id) } }).lean()).filter((a) => inRange(a.createdAt));

  const groups = { Completed: [], Ongoing: [], Pending: [], Delayed: [] };
  projects.forEach((p) => groups[p.status === 'Completed' ? 'Completed' : p.status === 'In Progress' ? 'Ongoing' : p.status === 'Delayed' || deadlineState(p).label === 'Overdue' ? 'Delayed' : 'Pending'].push(p));
  const open = tasks.filter((t) => t.status !== 'Approved');
  const rows = scoped.map((p) => {
    const mine = tasks.filter((t) => t.assignee === p._id), o = mine.filter((t) => t.status !== 'Approved'), a = apps.filter((x) => x.employee === p._id);
    return { ...p, hours: o.reduce((s, t) => s + (t.estimatedHours || 0), 0), done: mine.length - o.length, total: mine.length, late: o.filter((t) => deadlineState(t).label === 'Overdue').length, avg: a.length ? a.reduce((s, x) => s + avgScore(x.scores), 0) / a.length : 0, n: a.length };
  });
  const dep = departments.map((d) => { const r = rows.filter((x) => x.department === d && x.n); return { d, avg: r.length ? r.reduce((s, x) => s + x.avg, 0) / r.length : 0, count: rows.filter((x) => x.department === d).length }; });
  const exts = [...projects.flatMap((p) => p.extensions.map((e) => ({ ...e, where: `${p.code} (project)` }))), ...tasks.flatMap((t) => t.extensions.map((e) => ({ ...e, where: `${t.code} (task)` })))];

  return (
    <>
      <PageHeader title="Reports" sub="Filter by project, department, employee and date range (project end dates and task deadlines)." />
      <Card className="mb-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <Field label="Project"><select name="project" defaultValue={f?.project || ''}><option value="">All</option>{allProjects.map((p) => <option key={p._id} value={p._id}>{p.code}</option>)}</select></Field>
          <Field label="Department"><select name="department" defaultValue={f?.department || ''}><option value="">All</option>{departments.map((d) => <option key={d}>{d}</option>)}</select></Field>
          <Field label="Employee"><select name="employee" defaultValue={f?.employee || ''}><option value="">All</option>{people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></Field>
          <Field label="From"><input type="date" name="from" defaultValue={f?.from || ''} /></Field>
          <Field label="To"><input type="date" name="to" defaultValue={f?.to || ''} /></Field>
          <button className="rounded-full bg-ink px-5 py-2.5 text-sm text-white">Apply filters</button>
        </form>
      </Card>
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard icon={FolderKanban} value={projects.length} label="Projects" /><StatCard icon={CheckSquare} value={tasks.length - open.length} label={`Tasks approved of ${tasks.length}`} />
        <StatCard icon={AlertTriangle} value={open.filter((t) => deadlineState(t).label === 'Overdue').length} label="Overdue tasks" /><StatCard icon={Users} value={scoped.length} label="Employees" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card><p className="mb-2 font-medium">Project status</p>
          {projects.length === 0 ? <Empty>No projects match.</Empty> : <Table head={['Project', 'Leader', 'Status', 'Group', 'Ends']}>{Object.entries(groups).flatMap(([g, list]) => list.map((p) => <tr key={p._id}><Td c="font-medium">{p.code} {p.title}</Td><Td>{p.leader?.name}</Td><Td><Badge tone={statusTone(p.status)}>{p.status}</Badge></Td><Td>{g}</Td><Td>{fmt(p.endDate)}</Td></tr>))}</Table>}
        </Card>
        <Card><p className="mb-2 font-medium">Employee workload</p>
          {rows.length === 0 ? <Empty>No employees match.</Empty> : <Table head={['Employee', 'Open hours', 'Done', 'Late']}>{rows.map((r) => <tr key={r._id}><Td c="font-medium">{r.name}</Td><Td><div className="w-32"><Bar value={r.hours} max={r.capacity} over={r.hours > r.capacity} /></div><span className="text-xs text-black/50">{r.hours}/{r.capacity}h</span></Td><Td>{r.done}/{r.total}</Td><Td>{r.late}</Td></tr>)}</Table>}
        </Card>
        <Card><p className="mb-2 font-medium">Individual performance</p>
          {rows.length === 0 ? <Empty>No data.</Empty> : <Table head={['Employee', 'Department', 'Appraisals', 'Average']}>{rows.map((r) => <tr key={r._id}><Td c="font-medium">{r.name}</Td><Td>{r.department}</Td><Td>{r.n}</Td><Td>{r.n ? <Badge tone="green">{r.avg.toFixed(1)} / 5</Badge> : '—'}</Td></tr>)}</Table>}
        </Card>
        <Card><p className="mb-2 font-medium">Department performance</p>
          {dep.length === 0 ? <Empty>No departments yet.</Empty> : <Table head={['Department', 'People', 'Average score']}>{dep.map((d) => <tr key={d.d}><Td c="font-medium">{d.d}</Td><Td>{d.count}</Td><Td>{d.avg ? d.avg.toFixed(1) : '—'}</Td></tr>)}</Table>}
        </Card>
        <Card className="xl:col-span-2"><p className="mb-2 font-medium">Deadline extension history</p>
          {exts.length === 0 ? <Empty>No extensions in this range.</Empty> : <Table head={['Item', 'From', 'To', 'Reason', 'Status', 'Requested']}>{exts.map((e, i) => <tr key={i}><Td c="font-medium">{e.where}</Td><Td>{fmt(e.previous)}</Td><Td>{fmt(e.next)}</Td><Td>{e.reason}</Td><Td><Badge tone={e.status === 'Approved' ? 'green' : e.status === 'Rejected' ? 'red' : 'purple'}>{e.status}</Badge></Td><Td>{fmt(e.requestedAt)}</Td></tr>)}</Table>}
        </Card>
      </div>
    </>
  );
}
