import { db } from '@/lib/db';
import { getUser } from '@/lib/auth';
import { json, unauth } from '@/lib/mobile';
import { buildPage } from '@/lib/mobileRouter';

// GET /api/m/page?path=/projects/<id>  -> the screen the app should draw
export async function GET(req) {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const path = new URL(req.url).searchParams.get('path') || '/';
    return json(await buildPage(user, path));
  } catch (e) {
    return json({ error: e.message }, e.status || 500);
  }
}
