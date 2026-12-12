import { Project } from './models';
import { deadlineState } from './utils';

export const json = (o, status = 200) => Response.json(o, { status });
export const unauth = () => json({ error: 'Not signed in' }, 401);

export async function taskFilter(user) {
  if (user.role === 'member') return { assignee: user._id };
  const ids = (await Project.find(user.role === 'admin' ? {} : { leader: user._id }).select('_id').lean()).map((p) => p._id);
  return { project: { $in: ids } };
}

export const taskCard = (t) => ({
  id: String(t._id), code: t.code, title: t.title, project: t.project?.title || '', assignee: t.assignee?.name || '',
  status: t.status, progress: t.progress || 0, deadline: t.deadline, hours: t.estimatedHours || 0, priority: t.priority, state: deadlineState(t).label,
});
