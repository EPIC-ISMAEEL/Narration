import { Task } from './models';

// Open (not yet approved) estimated hours per employee
export async function openHours(userIds) {
  const tasks = await Task.find({ assignee: { $in: userIds }, status: { $ne: 'Approved' } }).select('assignee estimatedHours').lean();
  const m = {};
  tasks.forEach((t) => { const k = String(t.assignee); m[k] = (m[k] || 0) + (t.estimatedHours || 0); });
  return m;
}

export async function loadCheck(assigneeId, hours, excludeTaskId) {
  const filter = { assignee: assigneeId, status: { $ne: 'Approved' } };
  if (excludeTaskId) filter._id = { $ne: excludeTaskId };
  const tasks = await Task.find(filter).select('estimatedHours').lean();
  return tasks.reduce((a, t) => a + (t.estimatedHours || 0), 0) + hours;
}
