import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { User, AuditLog } from '@/lib/models';
import { signToken } from '@/lib/auth';
import { json } from '@/lib/mobile';

export async function POST(req) {
  try {
    await db();
    const { email = '', password = '' } = await req.json().catch(() => ({}));
    const id = String(email).toLowerCase().trim();
    const u = await User.findOne({ $or: [{ email: id }, { username: id }] });
    if (!id || !u || !u.active || !(await bcrypt.compare(String(password), u.passwordHash))) return json({ error: 'Wrong email/username or password.' }, 400);
    await AuditLog.create({ user: u._id, action: 'login', entity: 'User', detail: `${u.email} (mobile)` });
    return json({ token: await signToken(u._id, '30d'), user: { name: u.name, role: u.role, designation: u.designation } });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
