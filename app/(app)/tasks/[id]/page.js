import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Task, Project, User } from '@/lib/models';
import { loadCheck } from '@/lib/queries';
import { ser, fmt, fmtTime, statusTone, deadlineState } from '@/lib/utils';
import { PageHeader, Card, Badge, Bar, Field, FileLinks, Empty } from '@/components/ui';
import { ActionForm, Submit } from '@/components/forms';
import Chat from '@/components/Chat';
import Extensions from '@/components/Extensions';
import { updateProgress, submitTask, reviewTask, raiseConcern, resolveConcern, reassignTask, updateTask, deleteTask } from '../../../actions';

export default async function TaskPage({ params }) {
  const user = await requireUser();
  await db();
  const { id } = await params;
  const t = ser(await Task.findById(id).populate('assignee', 'name capacity').populate('project', 'code title leader members').populate('extensions.requester extensions.decidedBy history.by concerns.by', 'name').lean().catch(() => null));
  if (!t) notFound();
  const isLeader = t.project.leader === user._id, isAdmin = user.role === 'admin', isMine = t.assignee?._id === user._id;
  if (!isLeader && !isAdmin && !isMine) notFound();
  const s = deadlineState(t);
  const team = isLeader ? ser(await User.find({ _id: { $in: t.project.members } }).select('name capacity').lean()) : [];
  const canSubmit = isMine && ['To Do', 'In Progress', 'Rejected'].includes(t.status);
  const last = t.submissions[t.submissions.length - 1];
  const canDecide = t.extensions.map((e) => isAdmin || (isLeader && e.requester?._id === t.assignee?._id));
  return (
    <>
      <PageHeader title={t.title} sub={`${t.code} · ${t.project.code} ${t.project.title}`}>
        <Badge tone={statusTone(t.status)}>{t.status}</Badge><Badge tone={s.tone}>{s.label}</Badge><Badge>{t.priority} priority</Badge>
        <Link href={`/projects/${t.project._id}`} className="text-sm underline">Open project</Link>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <div className="grid gap-4 text-sm sm:grid-cols-4">
              <div><p className="text-xs text-black/45">Assigned to</p><p className="font-medium">{t.assignee?.name}</p></div>
              <div><p className="text-xs text-black/45">Estimated</p><p className="font-medium">{t.estimatedHours}h</p></div>
              <div><p className="text-xs text-black/45">Start</p><p className="font-medium">{fmt(t.startDate)}</p></div>
              <div><p className="text-xs text-black/45">Deadline</p><p className="font-medium">{fmt(t.deadline)}</p></div>
            </div>
            {t.description && <p className="mt-4 text-sm text-black/70">{t.description}</p>}
            {t.expectedOutcome && <p className="mt-2 text-sm"><span className="text-black/45">Expected outcome: </span>{t.expectedOutcome}</p>}
            <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-black/50"><span>Progress</span><span>{t.progress}%</span></div><Bar value={t.progress} /></div>
            {isMine && !['Submitted', 'Approved'].includes(t.status) && (
              <ActionForm action={updateProgress} className="mt-4 flex items-end gap-3" keep><input type="hidden" name="task" value={t._id} /><Field label="Update progress (%)" className="w-40"><input type="number" name="progress" min="0" max="99" defaultValue={t.progress} /></Field><Submit variant="light">Save progress</Submit></ActionForm>)}
          </Card>

          {canSubmit && (
            <Card tone="soft">
              <p className="mb-1 font-medium">{t.status === 'Rejected' ? 'Fix and resubmit' : 'Submit for verification'}</p>
              {t.status === 'Rejected' && last?.feedback && <p className="mb-3 rounded-2xl bg-red-100 px-4 py-2 text-sm text-red-800">Feedback: {last.feedback}</p>}
              <ActionForm action={submitTask} className="space-y-3">
                <input type="hidden" name="task" value={t._id} />
                <Field label="What did you do?"><textarea name="note" rows={3} /></Field>
                <Field label="Evidence (documents, images; 4 MB each)"><input type="file" name="files" multiple /></Field>
                <Submit>Mark complete and submit</Submit>
              </ActionForm>
            </Card>)}

          {isLeader && t.status === 'Submitted' && last && (
            <Card tone="mint">
              <p className="mb-1 font-medium">Review version {last.version}</p><p className="text-sm">{last.note}</p><FileLinks files={last.files} />
              <ActionForm action={reviewTask} className="mt-3 flex flex-wrap items-end gap-2"><input type="hidden" name="task" value={t._id} />
                <Field label="Feedback (required to reject)" className="min-w-52 flex-1"><input name="feedback" className="!bg-white/80" /></Field>
                <Submit name="decision" value="approve">Approve</Submit><Submit name="decision" value="reject" variant="red">Reject</Submit></ActionForm>
            </Card>)}

          <Card>
            <p className="mb-3 font-medium">Submissions and reviews</p>
            {t.submissions.length === 0 ? <Empty>Nothing submitted yet.</Empty> : [...t.submissions].reverse().map((x) => (
              <div key={x.version} className="mb-3 rounded-2xl bg-black/[.04] p-4 last:mb-0">
                <div className="flex items-center justify-between"><p className="text-sm font-medium">Version {x.version} · {fmtTime(x.submittedAt)}</p><Badge tone={statusTone(x.status)}>{x.status}</Badge></div>
                {x.note && <p className="mt-1 text-sm text-black/70">{x.note}</p>}<FileLinks files={x.files} />
                {x.feedback && <p className="mt-2 text-sm"><span className="text-black/45">Feedback: </span>{x.feedback}</p>}
              </div>))}
          </Card>

          <Extensions kind="task" id={t._id} original={t.originalDeadline} current={t.deadline} extensions={t.extensions} canRequest={t.status !== 'Approved'} canDecide={canDecide} />
          <Chat scope="task" refId={t._id} user={user} title="Task discussion" />
        </div>

        <div className="space-y-4">
          <Card>
            <p className="mb-3 font-medium">Concerns and questions</p>
            {t.concerns.length === 0 && <p className="text-sm text-black/50">None raised.</p>}
            {t.concerns.map((c) => (
              <div key={c._id} className="mb-3 rounded-2xl bg-black/[.04] p-3 text-sm">
                <p>{c.text}</p><p className="mt-1 text-xs text-black/45">{c.by?.name} · {fmtTime(c.at)}</p>
                {c.resolved ? <Badge tone="green">Resolved</Badge> : isLeader && <ActionForm action={resolveConcern} className="mt-2"><input type="hidden" name="task" value={t._id} /><input type="hidden" name="concern" value={c._id} /><Submit variant="light" className="!px-3 !py-1.5 text-xs">Mark resolved</Submit></ActionForm>}
              </div>))}
            {isMine && t.status !== 'Approved' && (
              <ActionForm action={raiseConcern} className="mt-3 space-y-2"><input type="hidden" name="task" value={t._id} /><Field label="Workload concern or question"><textarea name="text" rows={2} /></Field><Submit variant="light">Send to leader</Submit></ActionForm>)}
          </Card>
          {(isLeader || isAdmin) && t.status !== 'Approved' && (
            <Card>
              <p className="mb-3 font-medium">Edit task</p>
              <ActionForm action={updateTask} className="space-y-2" keep>
                <input type="hidden" name="task" value={t._id} />
                <Field label="Title"><input name="title" defaultValue={t.title} required /></Field>
                <Field label="Description"><textarea name="description" rows={2} defaultValue={t.description} /></Field>
                <Field label="Expected outcome"><input name="expectedOutcome" defaultValue={t.expectedOutcome} /></Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Hours"><input type="number" name="estimatedHours" min="0" step="0.5" defaultValue={t.estimatedHours} /></Field>
                  <Field label="Priority"><select name="priority" defaultValue={t.priority}>{['Low', 'Medium', 'High', 'Critical'].map((x) => <option key={x}>{x}</option>)}</select></Field>
                </div>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="override" /> Save anyway if over capacity</label>
                <Submit variant="light">Save changes</Submit>
              </ActionForm>
              <ActionForm action={deleteTask} confirm="Delete this task for good? This cannot be undone." className="mt-3 border-t border-black/10 pt-3">
                <input type="hidden" name="task" value={t._id} /><input type="hidden" name="redirect" value="/tasks" />
                <Submit variant="red">Delete task</Submit>
              </ActionForm>
            </Card>)}
          {isLeader && t.status !== 'Approved' && (
            <Card>
              <p className="mb-3 font-medium">Reassign</p>
              <ActionForm action={reassignTask} className="space-y-2">
                <input type="hidden" name="task" value={t._id} />
                <Field label="New owner"><select name="assignee" defaultValue={t.assignee?._id}>{team.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</select></Field>
                <Field label="Reason (required)"><input name="reason" required /></Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="override" /> Assign anyway if over capacity</label>
                <Submit variant="light">Reassign task</Submit>
              </ActionForm>
            </Card>)}
          <Card>
            <p className="mb-3 font-medium">Assignment history</p>
            <ul className="space-y-2 text-sm">{t.history.map((h, i) => <li key={i}><p>{h.text}</p><p className="text-xs text-black/45">{h.by?.name} · {fmtTime(h.at)}</p></li>)}</ul>
          </Card>
        </div>
      </div>
    </>
  );
}
