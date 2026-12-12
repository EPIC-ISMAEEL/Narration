import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { User, Task, Appraisal, PromotionCriteria } from '@/lib/models';
import { promotionProgress } from '@/lib/promotion';
import { ser, fmt, avgScore, statusTone } from '@/lib/utils';
import { PageHeader, Card, Badge, Field, Empty } from '@/components/ui';
import { ProfileCard, GaugeCard, ScoreGauge, LabelsCard } from '@/components/widgets';
import { ActionForm, Submit } from '@/components/forms';
import { updateEmployee, promote } from '../../../actions';

export default async function Employee({ params }) {
  const me = await requireUser(['admin', 'leader']);
  await db();
  const { id } = await params;
  const e = ser(await User.findById(id).select('-passwordHash').lean().catch(() => null));
  if (!e) notFound();
  const tasks = ser(await Task.find({ assignee: id }).populate('project', 'title code').sort({ createdAt: -1 }).lean());
  const apps = ser(await Appraisal.find({ employee: id, status: 'Finalized' }).sort({ createdAt: -1 }).lean());
  const crit = ser(await PromotionCriteria.find().lean());
  const open = tasks.filter((t) => t.status !== 'Approved');
  const hours = open.reduce((a, t) => a + (t.estimatedHours || 0), 0);
  const avg = apps.length ? apps.reduce((a, x) => a + avgScore(x.scores), 0) / apps.length : 0;
  return (
    <>
      <PageHeader title={e.name} sub={`${e.designation || 'No designation'} · joined ${fmt(e.joiningDate)}`}><Link href="/employees" className="text-sm underline">All employees</Link></PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4">
          <ProfileCard user={e} />
          <LabelsCard title="Skills" labels={e.skills || []} />
          <GaugeCard title="Workload" value={`${hours}h`} sub={`of ${e.capacity}h capacity`} pct={Math.round((hours / (e.capacity || 1)) * 100)} />
          <ScoreGauge value={avg} caption={`${apps.length} finalized appraisal(s)`} />
        </div>
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <p className="mb-3 font-medium">Work history</p>
            {tasks.length === 0 ? <Empty>No tasks assigned yet.</Empty> : tasks.map((t) => (
              <Link key={t._id} href={`/tasks/${t._id}`} className="flex items-center justify-between gap-3 border-b border-black/10 py-2.5 text-sm last:border-0">
                <span className="min-w-0"><span className="block truncate font-medium">{t.title}</span><span className="text-xs text-black/50">{t.project?.code} · {t.project?.title}</span></span>
                <span className="flex shrink-0 items-center gap-2"><span className="text-xs text-black/45">{fmt(t.deadline)}</span><Badge tone={statusTone(t.status)}>{t.status}</Badge></span>
              </Link>))}
          </Card>
          <Card>
            <p className="mb-3 font-medium">Promotion progress</p>
            {crit.length === 0 ? <Empty>No promotion criteria defined yet.</Empty> : crit.map((c) => {
              const pr = promotionProgress(e, apps, c);
              return (
                <div key={c._id} className="mb-3 rounded-2xl bg-black/[.04] p-4 last:mb-0">
                  <div className="flex items-center justify-between"><p className="font-medium">{c.position}</p><Badge tone={pr.eligible ? 'green' : 'gray'}>{pr.eligible ? 'Meets criteria' : `${pr.done}/${pr.total} met`}</Badge></div>
                  <ul className="mt-2 space-y-1 text-sm">{pr.checks.map((k) => <li key={k.label} className={k.ok ? '' : 'text-black/50'}>{k.ok ? '✓' : '○'} {k.label}</li>)}</ul>
                  {c.achievements?.length > 0 && <p className="mt-2 text-xs text-black/50">Also reviewed by management: {c.achievements.join('; ')}</p>}
                  {me.role === 'admin' && <ActionForm action={promote} className="mt-3"><input type="hidden" name="user" value={e._id} /><input type="hidden" name="position" value={c.position} /><Submit variant={pr.eligible ? 'dark' : 'light'}>Promote to {c.position}</Submit></ActionForm>}
                </div>);
            })}
            {e.promotions?.length > 0 && <p className="mt-3 text-xs text-black/50">History: {e.promotions.map((p) => `${p.position} (${fmt(p.date)})`).join(', ')}</p>}
          </Card>
          {me.role === 'admin' && (
            <Card>
              <p className="mb-4 font-medium">Edit profile</p>
              <ActionForm action={updateEmployee} className="grid gap-3 sm:grid-cols-2" keep>
                <input type="hidden" name="id" value={e._id} />
                <Field label="Designation"><input name="designation" defaultValue={e.designation} /></Field>
                <Field label="Department"><input name="department" defaultValue={e.department} /></Field>
                <Field label="Role"><select name="role" defaultValue={e.role}><option value="member">Team member</option><option value="leader">Project leader</option><option value="admin">Admin</option></select></Field>
                <Field label="Capacity (hours)"><input name="capacity" type="number" defaultValue={e.capacity} /></Field>
                <Field label="Skills" className="sm:col-span-2"><input name="skills" defaultValue={(e.skills || []).join(', ')} /></Field>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={e.active} /> Account active</label>
                <div className="sm:col-span-2"><Submit>Save changes</Submit></div>
              </ActionForm>
            </Card>)}
        </div>
      </div>
    </>
  );
}
