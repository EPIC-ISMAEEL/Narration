import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { AuditLog } from '@/lib/models';
import { ser, fmtTime } from '@/lib/utils';
import { PageHeader, Card, Empty } from '@/components/ui';

export default async function Audit({ searchParams }) {
  await requireUser(['admin']);
  await db();
  const q = ((await searchParams)?.q || '').trim();
  const rx = q ? { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } : null;
  const logs = ser(await AuditLog.find(rx ? { $or: [{ action: rx }, { entity: rx }, { detail: rx }] } : {}).sort({ createdAt: -1 }).limit(200).populate('user', 'name role').lean());
  return (
    <>
      <PageHeader title="Audit log" sub="Read-only record of important activity. Nobody can edit or delete these entries.">
        <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Filter by action, record or detail" className="!w-72" /><button className="rounded-full bg-ink px-5 py-2.5 text-sm text-white">Filter</button></form>
      </PageHeader>
      <Card className="overflow-x-auto !p-2">
        {logs.length === 0 ? <Empty>No entries.</Empty> : (
          <table className="w-full text-left text-sm"><thead className="text-xs text-black/45"><tr><th className="p-3">When</th><th className="p-3">Who</th><th className="p-3">Action</th><th className="p-3">Record</th><th className="p-3">Detail</th></tr></thead>
            <tbody>{logs.map((l) => <tr key={l._id} className="border-t border-black/10"><td className="whitespace-nowrap p-3 text-black/55">{fmtTime(l.createdAt)}</td><td className="whitespace-nowrap p-3">{l.user?.name || '—'}</td><td className="p-3 font-medium">{l.action}</td><td className="p-3 text-black/60">{l.entity}</td><td className="p-3 text-black/60">{l.detail}</td></tr>)}</tbody></table>)}
      </Card>
    </>
  );
}
