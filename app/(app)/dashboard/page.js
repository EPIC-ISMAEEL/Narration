import { FolderKanban, CheckSquare, AlertTriangle, ClipboardCheck, Users, Clock, Gauge, FileCheck2, CalendarClock, MessageSquare, Award, Inbox } from 'lucide-react';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project, Task, User, Message, Appraisal, PromotionCriteria } from '@/lib/models';
import { ser, fmt, pct, avgScore, deadlineState, fmtTime } from '@/lib/utils';
import { Card, Avatar, Bar, Empty } from '@/components/ui';
import { StatCard, BarsCard, GaugeCard, ScoreGauge, LineCard, MiniArea, ProgressCard, TimelineCard, StatusCard, UploadCard, TodoCard, RecentList, CalendarCard, DateChips, LabelsCard, FeatureCard, QuoteCard, NotifyCard } from '@/components/widgets';
import Link from 'next/link';

const DAY = 86400000;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

function approvalsByDay(tasks) {
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * DAY); return { key: d.toDateString(), label: d.toLocaleDateString('en-GB', { weekday: 'short' }).slice(0, 3), v: 0 }; });
  tasks.forEach((t) => t.submissions?.forEach((s) => { if (s.status === 'Approved' && s.reviewedAt) { const d = days.find((x) => x.key === new Date(s.reviewedAt).toDateString()); if (d) d.v++; } }));
  return days;
}

export default async function Dashboard({ searchParams }) {
  const user = await requireUser();
  await db();
  const sp = await searchParams;
  const off = Number(sp?.m) || 0;
  const now = new Date();
  const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + off, 1));
  const href = (n) => `?m=${n}`;

  const projFilter = user.role === 'admin' ? {} : user.role === 'leader' ? { leader: user._id } : { members: user._id };
  const projects = ser(await Project.find(projFilter).populate('leader', 'name').lean());
  const pids = projects.map((p) => p._id);
  const taskFilter = user.role === 'member' ? { assignee: user._id } : { project: { $in: pids } };
  const tasks = ser(await Task.find(taskFilter).populate('assignee', 'name capacity').lean());
  const open = tasks.filter((t) => t.status !== 'Approved');
  const overdue = open.filter((t) => deadlineState(t).label === 'Overdue');
  const week = now.getTime() + 7 * DAY;
  const dueSoon = open.filter((t) => new Date(t.deadline) <= week && new Date(t.deadline) >= now).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
  const trend = approvalsByDay(tasks);
  const deadlines = [...tasks.map((t) => t.deadline), ...projects.map((p) => p.endDate)];
  const upDays = Array.from({ length: 4 }, (_, i) => { const d = new Date(now.getTime() + i * DAY); return { date: d.toDateString(), num: d.getDate(), wd: d.toLocaleDateString('en-GB', { weekday: 'long' }), busy: deadlines.some((x) => new Date(x).toDateString() === d.toDateString()) }; });
  const progressBars = projects.slice(0, 4).map((p) => { const pt = tasks.filter((t) => t.project === p._id); return { label: p.code, a: pt.filter((t) => t.status === 'Approved').length, b: pt.filter((t) => t.status !== 'Approved').length }; });
  const doneAll = tasks.filter((t) => t.status === 'Approved').length;
  const head = <div className="mb-6 md:pr-40"><h1 className="text-3xl font-semibold tracking-tight">{greeting()}, {user.name.split(' ')[0]}!</h1><p className="mt-1 text-sm text-black/55">{{ admin: 'Company-wide view', leader: 'Your projects and team', member: 'Your work this week' }[user.role]}</p></div>;
  const trendTotal = trend.reduce((a, b) => a + b.v, 0);

  /* ---------------- MEMBER ---------------- */
  if (user.role === 'member') {
    const hours = open.reduce((a, t) => a + (t.estimatedHours || 0), 0);
    const apps = ser(await Appraisal.find({ employee: user._id, status: 'Finalized' }).sort({ createdAt: -1 }).populate('reviewer', 'name').lean());
    const avg = apps.length ? apps.reduce((a, x) => a + avgScore(x.scores), 0) / apps.length : 0;
    const crit = ser(await PromotionCriteria.find().lean());
    const months = (now - new Date(user.joiningDate)) / (30.4 * DAY);
    const next = crit.find((c) => c.position !== user.designation) || null;
    const next2 = next && { when: next.position, text: `${Math.round(months)}/${next.minMonths} months · score ${avg ? avg.toFixed(1) : '–'}/${next.minScore}`, active: true };
    const focus = [...open].sort((a, b) => new Date(a.deadline) - new Date(b.deadline))[0];
    return (<>{head}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard icon={CheckSquare} value={open.length} label="Open tasks" href="/tasks" />
            <StatCard icon={Clock} value={`${hours}h`} label={`of ${user.capacity}h capacity`} />
            <StatCard icon={CalendarClock} value={dueSoon.length} label="Due in 7 days" />
            <StatCard icon={AlertTriangle} value={overdue.length} label="Overdue" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <GaugeCard title="Workload" value={`${hours}h`} sub={`${pct(hours, user.capacity)}% of ${user.capacity}h`} pct={pct(hours, user.capacity)} note={hours > user.capacity ? 'You are over capacity. Raise a concern on a task.' : 'You are within your capacity.'} />
            <ScoreGauge value={avg} caption={apps.length ? `Average of ${apps.length} finalized appraisal${apps.length > 1 ? 's' : ''}.` : 'Your first appraisal will show up here.'} />
          </div>
          <Card>
            <div className="mb-3 flex items-center justify-between"><p className="font-medium">My tasks</p><Link href="/tasks" className="text-xs text-black/50 underline">See all</Link></div>
            {open.length === 0 ? <Empty>No open tasks. New assignments will appear here.</Empty> : open.slice(0, 6).map((t) => { const s = deadlineState(t); return (
              <Link key={t._id} href={`/tasks/${t._id}`} className="flex items-center gap-3 border-b border-black/10 py-3 last:border-0">
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{t.title}</p><div className="mt-1.5 w-40"><Bar value={t.progress} /></div></div>
                <span className="text-xs text-black/50">{fmt(t.deadline)}</span>
                <span className={`rounded-full px-2.5 py-0.5 text-xs ${s.tone === 'red' ? 'bg-red-100 text-red-800' : s.tone === 'purple' ? 'bg-lilac' : s.tone === 'green' ? 'bg-mint' : 'bg-black/[.07]'}`}>{s.label}</span>
              </Link>); })}
          </Card>
          <div className="grid gap-4 md:grid-cols-2"><LineCard title="Tasks approved this week" value={trendTotal} sub="Across your tasks" points={trend} />{next ? <TimelineCard title={`Path to ${next.position}`} items={[next2, ...next.achievements.slice(0, 2).map((a) => ({ when: a, text: 'Achievement' }))]} /> : <Card><p className="font-medium">Career path</p><p className="mt-2 text-sm text-black/55">Your admin has not published promotion requirements yet.</p></Card>}</div>
        </div>
        <div className="space-y-4 lg:col-span-4">
          {focus ? <UploadCard pct={focus.progress} title={focus.title} note={`Next due ${fmt(focus.deadline)}`} href={`/tasks/${focus._id}`} /> : <UploadCard pct={0} title="No active task" note="Enjoy the quiet." />}
          <TodoCard title="Due soon" items={dueSoon.slice(0, 4).map((t) => ({ icon: CalendarClock, title: t.title, sub: `Due ${fmt(t.deadline)} · ${t.estimatedHours}h`, href: `/tasks/${t._id}` }))} empty="Nothing due this week." />
          <DateChips days={upDays} />
          <CalendarCard month={month} marked={deadlines} prev={href(off - 1)} next={href(off + 1)} />
          <LabelsCard title="My skills" labels={user.skills || []} active={next?.skills || []} />
        </div></div></>);
  }

  /* ---------------- LEADER ---------------- */
  if (user.role === 'leader') {
    const review = tasks.filter((t) => t.status === 'Submitted');
    const memberIds = [...new Set(projects.flatMap((p) => p.members))];
    const team = ser(await User.find({ _id: { $in: memberIds } }).lean());
    const load = team.map((m) => ({ ...m, hours: open.filter((t) => t.assignee?._id === m._id).reduce((a, t) => a + (t.estimatedHours || 0), 0) }));
    const msgs = ser(await Message.find({ $or: [{ scope: 'management' }, { scope: 'project', ref: { $in: pids } }] }).sort({ createdAt: -1 }).limit(4).populate('sender', 'name').lean());
    const lead = projects.filter((p) => p.status !== 'Completed').sort((a, b) => new Date(a.endDate) - new Date(b.endDate))[0];
    return (<>{head}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard icon={FolderKanban} value={projects.length} label="My projects" href="/projects" />
            <StatCard icon={CheckSquare} value={open.length} label="Open tasks" href="/tasks" />
            <StatCard icon={ClipboardCheck} value={review.length} label="Awaiting review" href="/tasks" />
            <StatCard icon={AlertTriangle} value={overdue.length} label="Overdue" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <BarsCard title="Task progress" sub="Done vs open per project" big={doneAll} bigLabel="Approved" bars={progressBars} />
            <GaugeCard title="Delivery" value={`${pct(doneAll, tasks.length)}%`} sub={`${doneAll} of ${tasks.length} tasks`} pct={pct(doneAll, tasks.length)} note="Share of tasks approved across your projects." />
          </div>
          <Card>
            <p className="mb-3 font-medium">Team workload</p>
            {load.length === 0 ? <Empty>Add people to a project to see their workload.</Empty> : load.map((m) => (
              <div key={m._id} className="flex items-center gap-3 border-b border-black/10 py-3 last:border-0">
                <Avatar name={m.name} /><div className="w-36 min-w-0"><p className="truncate text-sm font-medium">{m.name}</p><p className="truncate text-xs text-black/50">{m.designation}</p></div>
                <div className="flex-1"><Bar value={m.hours} max={m.capacity} over={m.hours > m.capacity} /></div><span className={`w-20 text-right text-xs ${m.hours > m.capacity ? 'font-medium text-red-700' : 'text-black/55'}`}>{m.hours}/{m.capacity}h</span>
              </div>))}
          </Card>
          <div className="grid gap-4 md:grid-cols-2"><LineCard title="Approvals this week" value={trendTotal} sub="Tasks you approved" points={trend} /><RecentList title="Recent messages" rows={msgs.map((m) => ({ name: m.sender?.name || '—', text: m.text || 'Sent a file', time: fmtTime(m.createdAt).split(',').pop() }))} /></div>
        </div>
        <div className="space-y-4 lg:col-span-4">
          {lead ? <StatusCard title={lead.title} status={`${lead.status} · due ${fmt(lead.endDate)}`} pct={pct(tasks.filter((t) => t.project === lead._id && t.status === 'Approved').length, tasks.filter((t) => t.project === lead._id).length)} note="Task completion for your nearest deadline" cta="Open project" href={`/projects/${lead._id}`} /> : <StatusCard title="No active project" status="Waiting for the admin" pct={0} note="You will be notified when one is assigned." />}
          <TodoCard title="Needs your review" items={review.slice(0, 4).map((t) => ({ icon: FileCheck2, title: t.title, sub: `${t.assignee?.name} · v${t.submissions.length}`, href: `/tasks/${t._id}` }))} empty="No submissions waiting." />
          <DateChips days={upDays} />
          <CalendarCard month={month} marked={deadlines} prev={href(off - 1)} next={href(off + 1)} />
        </div></div></>);
  }

  /* ---------------- ADMIN ---------------- */
  const people = ser(await User.find({ active: true }).lean());
  const pendingDel = projects.flatMap((p) => p.deliverables.filter((d) => d.status === 'Submitted').map((d) => ({ p, d })));
  const pendingExt = projects.flatMap((p) => [...p.extensions.map((e, i) => ({ e, p, kind: 'Project' })), ...tasks.filter((t) => t.project === p._id).flatMap((t) => t.extensions.map((e) => ({ e, p, kind: 'Task', t })))]).filter((x) => x.e.status === 'Pending');
  const msgs = ser(await Message.find({ scope: 'management' }).sort({ createdAt: -1 }).limit(4).populate('sender', 'name').lean());
  const pendingApp = await Appraisal.countDocuments({ status: 'Pending Admin Review' });
  const upcoming = projects.filter((p) => p.status !== 'Completed').sort((a, b) => new Date(a.endDate) - new Date(b.endDate)).slice(0, 4).map((p, i) => ({ when: fmt(p.endDate), text: `${p.title} · ${p.status}`, active: i === 0 }));
  const delivDone = projects.reduce((a, p) => a + p.deliverables.filter((d) => d.status === 'Approved').length, 0), delivAll = projects.reduce((a, p) => a + p.deliverables.length, 0);
  return (<>{head}
    <div className="grid gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-8">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard icon={FolderKanban} value={projects.filter((p) => p.status !== 'Completed').length} label="Active projects" href="/projects" />
          <StatCard icon={Users} value={people.length} label="Active employees" href="/employees" />
          <StatCard icon={AlertTriangle} value={overdue.length} label="Overdue tasks" />
          <StatCard icon={FileCheck2} value={pendingDel.length} label="Deliverables to approve" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <BarsCard title="Project progress" sub="Approved vs open tasks" big={doneAll} bigLabel="Tasks approved" bars={progressBars} />
          <GaugeCard title="Deliverables" value={`${pct(delivDone, delivAll)}%`} sub={`${delivDone} of ${delivAll} approved`} pct={pct(delivDone, delivAll)} note="Across every project in the company." />
        </div>
        <LineCard title="Task approvals, last 7 days" value={trendTotal} sub="Verified by project leaders" points={trend} />
        <div className="grid gap-4 md:grid-cols-3">
          <MiniArea title="Tasks created" value={tasks.length} values={trend.map((x, i) => x.v + i)} />
          <ProgressCard title="On-time delivery" value={`${pct(tasks.length - overdue.length, tasks.length)}%`} delta={`${overdue.length} late`} pct={pct(tasks.length - overdue.length, tasks.length)} />
          <NotifyCard title="Waiting for you" rows={[{ label: 'Deliverables', count: pendingDel.length }, { label: 'Extensions', count: pendingExt.length }, { label: 'Appraisals', count: pendingApp }]} />
        </div>
        <div className="grid gap-4 md:grid-cols-2"><TimelineCard title="Upcoming project deadlines" icon={CalendarClock} items={upcoming} /><RecentList title="Management group" rows={msgs.map((m) => ({ name: m.sender?.name || '—', text: m.text || 'Sent a file', time: fmtTime(m.createdAt).split(',').pop() }))} /></div>
      </div>
      <div className="space-y-4 lg:col-span-4">
        <StatusCard title="Deliverable approvals" status={pendingDel.length ? 'In progress' : 'Clear'} pct={pct(delivDone, delivAll)} note={`${pendingDel.length} waiting for your decision`} cta="Review projects" href="/projects" />
        <TodoCard title="To-do list" items={[...pendingDel.slice(0, 3).map(({ p, d }) => ({ icon: FileCheck2, title: `Approve “${d.title}”`, sub: p.title, href: `/projects/${p._id}` })), ...pendingExt.slice(0, 2).map(({ e, p, kind, t }) => ({ icon: CalendarClock, title: `${kind} extension to ${fmt(e.next)}`, sub: t?.title || p.title, href: t ? `/tasks/${t._id}` : `/projects/${p._id}` })), ...(pendingApp ? [{ icon: Award, title: `Finalize ${pendingApp} appraisal${pendingApp > 1 ? 's' : ''}`, sub: 'Performance', href: '/performance' }] : [])]} />
        <CalendarCard month={month} marked={deadlines} prev={href(off - 1)} next={href(off + 1)} />
        <DateChips days={upDays} />
      </div></div></>);
}
