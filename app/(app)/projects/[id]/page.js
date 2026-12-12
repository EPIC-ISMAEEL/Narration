import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project, Task, User } from '@/lib/models';
import { openHours } from '@/lib/queries';
import { ser, fmt, pct, statusTone, deadlineState } from '@/lib/utils';
import { PageHeader, Card, Badge, Bar, Avatar, Field, FileLinks, Empty, LinkBtn } from '@/components/ui';
import { GaugeCard, DateChips } from '@/components/widgets';
import { ActionForm, Submit } from '@/components/forms';
import Chat from '@/components/Chat';
import Extensions from '@/components/Extensions';
import { addMember, removeMember, setProjectStatus, submitDeliverable, reviewDeliverable, closeProject } from '../../../actions';

export default async function ProjectPage({ params }) {
  const user = await requireUser();
  await db();
  const { id } = await params;
  const p = ser(await Project.findById(id).populate('leader', 'name designation').populate('members', 'name designation capacity').populate('extensions.requester extensions.decidedBy', 'name').lean().catch(() => null));
  if (!p) notFound();
  const isLeader = p.leader._id === user._id, isAdmin = user.role === 'admin';
  if (!isAdmin && !isLeader && !p.members.some((m) => m._id === user._id)) notFound();
  const tasks = ser(await Task.find({ project: id }).populate('assignee', 'name').sort({ createdAt: 1 }).lean());
  const hours = await openHours(p.members.map((m) => m._id));
  const pool = isLeader ? ser(await User.find({ role: 'member', active: true, _id: { $nin: p.members.map((m) => m._id) } }).sort({ name: 1 }).lean()) : [];
  const poolHours = isLeader ? await openHours(pool.map((m) => m._id)) : {};
  const done = tasks.filter((t) => t.status === 'Approved').length, ds = deadlineState(p);
  const mandatoryOpen = p.deliverables.filter((d) => d.mandatory && d.status !== 'Approved').length;
  return (
    <>
      <PageHeader title={p.title} sub={`${p.code} · Led by ${p.leader.name} · ${fmt(p.startDate)} to ${fmt(p.endDate)}`}>
        <Badge tone={statusTone(p.status)}>{p.status}</Badge><Badge tone={ds.tone}>{ds.label}</Badge>
        {isLeader && <LinkBtn href={`/tasks/new?project=${p._id}`}>New task</LinkBtn>}
        {(isLeader || isAdmin) && p.status !== 'Completed' && (
          <ActionForm action={setProjectStatus} className="flex items-center gap-2" keep>
            <input type="hidden" name="project" value={p._id} />
            <select name="status" defaultValue={p.status} className="!w-40 !py-2">{['Not Started', 'In Progress', 'On Hold', 'Delayed'].map((s) => <option key={s}>{s}</option>)}</select>
            <Submit variant="light">Set status</Submit>
          </ActionForm>)}
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card><p className="mb-1 font-medium">About</p><p className="text-sm text-black/70">{p.description || 'No description.'}</p>{p.objectives && <p className="mt-3 text-sm"><span className="text-black/50">Objectives: </span>{p.objectives}</p>}</Card>
          <Card>
            <div className="mb-3 flex items-center justify-between"><p className="font-medium">Tasks</p><span className="text-xs text-black/50">{done}/{tasks.length} approved</span></div>
            {tasks.length === 0 ? <Empty>No tasks yet.</Empty> : tasks.map((t) => { const s = deadlineState(t); return (
              <Link key={t._id} href={`/tasks/${t._id}`} className="flex items-center gap-3 border-b border-black/10 py-2.5 text-sm last:border-0">
                <span className="min-w-0 flex-1"><span className="block truncate font-medium">{t.title}</span><span className="text-xs text-black/50">{t.assignee?.name} · {t.estimatedHours}h · due {fmt(t.deadline)}</span></span>
                <Badge tone={s.tone === 'red' ? 'red' : 'gray'}>{s.label === 'On track' ? t.priority : s.label}</Badge><Badge tone={statusTone(t.status)}>{t.status}</Badge>
              </Link>); })}
          </Card>
          <Card>
            <p className="mb-3 font-medium">Deliverables</p>
            {p.deliverables.length === 0 && <Empty>No deliverables were defined.</Empty>}
            <div className="space-y-3">
              {p.deliverables.map((d) => (
                <div key={d._id} className="rounded-2xl bg-black/[.04] p-4">
                  <div className="flex items-center justify-between gap-2"><p className="font-medium">{d.title}{!d.mandatory && <span className="ml-2 text-xs text-black/45">optional</span>}</p><Badge tone={statusTone(d.status === 'Submitted' ? 'Submitted' : d.status)}>{d.status}</Badge></div>
                  {d.note && <p className="mt-1 text-sm text-black/65">{d.note}</p>}<FileLinks files={d.files} />
                  {d.feedback && <p className="mt-2 text-sm text-red-800">Admin feedback: {d.feedback}</p>}
                  {isLeader && ['Pending', 'Rejected'].includes(d.status) && (
                    <ActionForm action={submitDeliverable} className="mt-3 grid gap-2 sm:grid-cols-[1fr_200px_auto] sm:items-end">
                      <input type="hidden" name="project" value={p._id} /><input type="hidden" name="deliverable" value={d._id} />
                      <Field label="Note / stakeholder validation"><input name="note" /></Field><Field label="Evidence files"><input type="file" name="files" multiple /></Field><Submit>{d.status === 'Rejected' ? 'Resubmit' : 'Submit to admin'}</Submit>
                    </ActionForm>)}
                  {isAdmin && d.status === 'Submitted' && (
                    <ActionForm action={reviewDeliverable} className="mt-3 flex flex-wrap items-end gap-2">
                      <input type="hidden" name="project" value={p._id} /><input type="hidden" name="deliverable" value={d._id} />
                      <Field label="Feedback (required to reject)" className="min-w-48 flex-1"><input name="feedback" /></Field><Submit name="decision" value="approve" variant="mint">Approve</Submit><Submit name="decision" value="reject" variant="red">Reject</Submit>
                    </ActionForm>)}
                </div>))}
            </div>
            {isAdmin && p.status !== 'Completed' && (
              <ActionForm action={closeProject} className="mt-4 flex items-center gap-3"><input type="hidden" name="project" value={p._id} /><Submit>Close project</Submit><span className="text-xs text-black/50">{mandatoryOpen ? `${mandatoryOpen} mandatory deliverable(s) still need approval.` : 'All mandatory deliverables are approved.'}</span></ActionForm>)}
          </Card>
          <Extensions kind="project" id={p._id} original={p.originalEndDate} current={p.endDate} extensions={p.extensions} canRequest={(isLeader || isAdmin) && p.status !== 'Completed'} canDecide={p.extensions.map(() => isAdmin)} />
          <Chat scope="project" refId={p._id} user={user} title="Project discussion" />
        </div>
        <div className="space-y-4">
          <GaugeCard title="Progress" value={`${pct(done, tasks.length)}%`} sub={`${done} of ${tasks.length} tasks`} pct={pct(done, tasks.length)} />
          <Card>
            <p className="mb-3 font-medium">Team</p>
            <div className="space-y-3">
              {p.members.length === 0 && <Empty>No members yet.</Empty>}
              {p.members.map((m) => (
                <div key={m._id} className="flex items-center gap-3">
                  <Avatar name={m.name} /><div className="min-w-0 flex-1"><Link href={user.role === 'member' ? '#' : `/employees/${m._id}`} className="block truncate text-sm font-medium">{m.name}</Link><Bar value={hours[m._id] || 0} max={m.capacity} over={(hours[m._id] || 0) > m.capacity} /><p className="mt-0.5 text-[11px] text-black/45">{hours[m._id] || 0}/{m.capacity}h open</p></div>
                  {isLeader && <ActionForm action={removeMember}><input type="hidden" name="project" value={p._id} /><input type="hidden" name="user" value={m._id} /><Submit variant="light" className="!px-3 !py-1.5 text-xs">Remove</Submit></ActionForm>}
                </div>))}
            </div>
            {isLeader && (
              <ActionForm action={addMember} className="mt-4 space-y-2 border-t border-black/10 pt-4">
                <input type="hidden" name="project" value={p._id} />
                <Field label="Add an available employee"><select name="user" required><option value="">Choose…</option>{pool.map((m) => <option key={m._id} value={m._id}>{m.name} · {poolHours[m._id] || 0}/{m.capacity}h · {(m.skills || []).slice(0, 2).join(', ')}</option>)}</select></Field>
                <Submit>Add to team</Submit>
              </ActionForm>)}
          </Card>
        </div>
      </div>
    </>
  );
}
