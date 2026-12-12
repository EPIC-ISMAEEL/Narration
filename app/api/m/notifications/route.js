import { db } from '@/lib/db';
import { Notification } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { json, unauth } from '@/lib/mobile';

export async function GET() {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const items = await Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(60).lean();
    return json({ items: items.map((n) => ({ text: n.text, read: n.read, date: n.createdAt })) });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}

export async function POST() {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    await Notification.updateMany({ user: user._id, read: false }, { read: true });
    return json({ ok: true });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
