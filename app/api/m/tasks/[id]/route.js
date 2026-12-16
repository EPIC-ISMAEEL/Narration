import { db } from '@/lib/db';
import { Task } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { json, unauth, taskCard } from '@/lib/mobile';
import { deleteTask } from '@/app/actions';

export async function GET(_req, { params }) {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const { id } = await params;
    const t = await Task.findById(id).populate('assignee', 'name').populate('project', 'title leader').populate('concerns.by', 'name').lean().catch(() => null);
    if (!t) return json({ error: 'Task not found.' }, 404);
    const isMine = String(t.assignee?._id) === user._id, isLeader = String(t.project.leader) === user._id, isAdmin = user.role === 'admin';
    if (!isMine && !isLeader && !isAdmin) return json({ error: 'Not allowed.' }, 403);
    return json({
      task: { ...taskCard(t), description: t.description, expectedOutcome: t.expectedOutcome, originalDeadline: t.originalDeadline },
      flags: {
        canProgress: isMine && !['Submitted', 'Approved'].includes(t.status),
        canSubmit: isMine && ['To Do', 'In Progress', 'Rejected'].includes(t.status),
        canReview: isLeader && t.status === 'Submitted',
        canConcern: isMine && t.status !== 'Approved',
        canEdit: (isLeader || isAdmin) && t.status !== 'Approved',
      },
      submissions: [...t.submissions].reverse().map((s) => ({ version: s.version, status: s.status, note: s.note, feedback: s.feedback, date: s.submittedAt, files: (s.files || []).map((f) => f.name) })),
      concerns: t.concerns.map((c) => ({ text: c.text, by: c.by?.name || '', resolved: c.resolved })),
    });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}

// DELETE
export async function DELETE(_req, { params }) {
  const { id } = await params;
  const fd = new FormData();
  fd.set('task', id);
  const r = await deleteTask(null, fd);
  return r?.error ? json({ error: r.error }, 400) : json({ ok: r?.ok || 'Deleted.' });
}
