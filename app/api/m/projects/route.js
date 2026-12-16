import { db } from '@/lib/db';
import { Project } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { openHours } from '@/lib/queries';
import { json, unauth } from '@/lib/mobile';

// Projects the signed-in leader runs, with team members and their current load (for the "New task" screen).
export async function GET() {
  try {
    const user = await getUser();
    if (!user) return unauth();
    if (user.role !== 'leader') return json({ projects: [] });
    await db();
    const projects = await Project.find({ leader: user._id, status: { $ne: 'Completed' } }).populate('members', 'name capacity').lean();
    const hours = await openHours([...new Set(projects.flatMap((p) => p.members.map((m) => String(m._id))))]);
    return json({
      projects: projects.map((p) => ({
        id: String(p._id), code: p.code, title: p.title,
        members: p.members.map((m) => ({ id: String(m._id), name: m.name, capacity: m.capacity, hours: hours[String(m._id)] || 0 })),
      })),
    });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
