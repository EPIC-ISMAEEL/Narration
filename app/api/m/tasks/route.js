import { db } from '@/lib/db';
import { Task } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { json, unauth, taskFilter, taskCard } from '@/lib/mobile';

export async function GET(req) {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const view = new URL(req.url).searchParams.get('view') || 'open';
    const status = view === 'done' ? 'Approved' : view === 'review' ? 'Submitted' : { $ne: 'Approved' };
    const tasks = await Task.find({ ...(await taskFilter(user)), status }).populate('project', 'title').populate('assignee', 'name').sort({ deadline: 1 }).limit(100).lean();
    return json({ tasks: tasks.map(taskCard) });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
