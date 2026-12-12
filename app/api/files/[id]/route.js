import { db } from '@/lib/db';
import { FileDoc } from '@/lib/models';
import { getUser } from '@/lib/auth';

export async function GET(_req, { params }) {
  const user = await getUser();
  if (!user) return new Response('Unauthorized', { status: 401 });
  const { id } = await params;
  await db();
  const f = await FileDoc.findById(id).lean().catch(() => null);
  if (!f) return new Response('Not found', { status: 404 });
  return new Response(f.data.buffer ? Buffer.from(f.data.buffer) : f.data, {
    headers: { 'Content-Type': f.mime || 'application/octet-stream', 'Content-Disposition': `attachment; filename="${encodeURIComponent(f.name)}"`, 'X-Content-Type-Options': 'nosniff' },
  });
}
