import { db } from '@/lib/db';
import { Task, Project, User, Notification } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { json, unauth, taskFilter, taskCard } from '@/lib/mobile';
import { deadlineState, pct } from '@/lib/utils';

const DAY = 86400000;

export async function GET() {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const unread = await Notification.countDocuments({ user: user._id, read: false });
    const tasks = await Task.find(await taskFilter(user)).populate('project', 'title').populate('assignee', 'name').lean();
    const open = tasks.filter((t) => t.status !== 'Approved');
    const overdue = open.filter((t) => deadlineState(t).label === 'Overdue');
    const soon = open.filter((t) => new Date(t.deadline) >= new Date() && new Date(t.deadline) <= Date.now() + 7 * DAY).sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    const done = tasks.length - open.length;
    let stats, listTitle, items, gauge;

    if (user.role === 'member') {
      const hours = open.reduce((a, t) => a + (t.estimatedHours || 0), 0);
      stats = [{ label: 'Open tasks', value: String(open.length) }, { label: 'Open hours', value: `${hours}/${user.capacity}h` }, { label: 'Due in 7 days', value: String(soon.length) }, { label: 'Overdue', value: String(overdue.length) }];
      listTitle = 'Due soon';
      items = soon.length ? soon : [...open].sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
      gauge = { label: 'Workload', pct: pct(hours, user.capacity), note: hours > user.capacity ? 'Over capacity. Raise a concern on a task.' : `${hours}h of ${user.capacity}h capacity` };
    } else if (user.role === 'leader') {
      const review = tasks.filter((t) => t.status === 'Submitted');
      stats = [{ label: 'My projects', value: String(await Project.countDocuments({ leader: user._id })) }, { label: 'Open tasks', value: String(open.length) }, { label: 'Awaiting review', value: String(review.length) }, { label: 'Overdue', value: String(overdue.length) }];
      listTitle = 'Needs your review';
      items = review;
      gauge = { label: 'Delivery', pct: pct(done, tasks.length), note: `${done} of ${tasks.length} tasks approved` };
    } else {
      const projects = await Project.find().lean();
      const dAll = projects.reduce((a, p) => a + p.deliverables.length, 0), dDone = projects.reduce((a, p) => a + p.deliverables.filter((d) => d.status === 'Approved').length, 0);
      const waiting = projects.reduce((a, p) => a + p.deliverables.filter((d) => d.status === 'Submitted').length, 0);
      stats = [{ label: 'Active projects', value: String(projects.filter((p) => p.status !== 'Completed').length) }, { label: 'Employees', value: String(await User.countDocuments({ active: true })) }, { label: 'Overdue tasks', value: String(overdue.length) }, { label: 'To approve', value: String(waiting) }];
      listTitle = 'Overdue tasks';
      items = overdue;
      gauge = { label: 'Deliverables', pct: pct(dDone, dAll), note: `${dDone} of ${dAll} approved` };
    }
    return json({ user: { name: user.name, role: user.role, designation: user.designation }, unread, stats, gauge, listTitle, items: items.slice(0, 6).map(taskCard) });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
