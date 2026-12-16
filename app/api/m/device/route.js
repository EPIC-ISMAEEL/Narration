import { db } from '@/lib/db';
import { Device } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { json, unauth } from '@/lib/mobile';

// The app calls this after sign-in (register) and on sign-out (remove).
export async function POST(req) {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const { token, remove } = await req.json().catch(() => ({}));
    if (!token) return json({ error: 'Missing token.' }, 400);
    if (remove === true || remove === 'true') await Device.deleteOne({ user: user._id, token });
    else await Device.findOneAndUpdate({ token }, { user: user._id, token }, { upsert: true });
    return json({ ok: true });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
