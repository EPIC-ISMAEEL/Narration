import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Appraisal, Project, User, PromotionCriteria } from '@/lib/models';
import { promotionProgress } from '@/lib/promotion';
import { ser, fmt, avgScore, SCORE_KEYS, statusTone } from '@/lib/utils';
import { PageHeader, Card, Badge, Field, Empty, Bar } from '@/components/ui';
import { ScoreGauge, TimelineCard, QuoteCard } from '@/components/widgets';
import { ActionForm, Submit } from '@/components/forms';
import { createAppraisal, finalizeAppraisal, respondAppraisal, resolveAppeal, savePromotion, deletePromotion } from '../../actions';

function Scores({ s }) {
  return <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">{SCORE_KEYS.map(([k, l]) => <div key={k}><div className="mb-1 flex justify-between text-xs text-black/55"><span>{l}</span><span>{s?.[k]}/5</span></div><Bar value={s?.[k] || 0} max={5} tone="mint" /></div>)}</div>;
}

export default async function Performance() {
  const user = await requireUser();
  await db();
  const crit = ser(await PromotionCriteria.find().sort({ minMonths: 1 }).lean());
  const base = Appraisal.find().populate('employee', 'name designation').populate('reviewer', 'name').sort({ createdAt: -1 });
  const apps = ser(await (user.role === 'member' ? base.where({ employee: user._id, status: 'Finalized' }) : user.role === 'leader' ? base.where({ reviewer: user._id }) : base).lean());

  /* ---------- member ---------- */
  if (user.role === 'member') {
    const avg = apps.length ? apps.reduce((a, x) => a + avgScore(x.scores), 0) / apps.length : 0;
    return (<>
      <PageHeader title="Performance" sub="Your appraisals and the road to your next role." />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4"><ScoreGauge value={avg} caption={apps.length ? `${apps.length} finalized appraisal(s)` : 'No appraisal yet.'} />
          {crit.map((c) => { const pr = promotionProgress(user, apps, c); return <TimelineCard key={c._id} title={c.position} items={[...pr.checks.map((k) => ({ when: k.label, text: k.ok ? 'Met' : 'Not yet', active: k.ok })), ...(c.achievements || []).map((a) => ({ when: a, text: 'Reviewed by management' }))]} />; })}
          {crit.length === 0 && <Card><p className="text-sm text-black/55">Promotion requirements have not been published yet.</p></Card>}
        </div>
        <div className="space-y-4 lg:col-span-2">
          {apps.length === 0 && <Empty>Your first appraisal will appear here once it is finalized.</Empty>}
          {apps.map((a) => (
            <Card key={a._id}>
              <div className="flex items-center justify-between"><p className="font-medium">{a.period || 'Appraisal'} · {fmt(a.createdAt)}</p><Badge tone="green">{avgScore(a.scores).toFixed(1)} / 5</Badge></div>
              <Scores s={a.scores} />
              <p className="mt-4 text-sm text-black/70">{a.feedback}</p><p className="mt-1 text-xs text-black/45">From {a.reviewer?.name}</p>
              {a.adminNote && <p className="mt-2 text-sm"><span className="text-black/45">Admin note: </span>{a.adminNote}</p>}
              {a.response ? <div className="mt-3 rounded-2xl bg-black/[.04] p-3 text-sm"><p className="text-xs text-black/45">Your response · {a.appealStatus}</p><p>{a.response}</p>{a.appealDecision && <p className="mt-1"><span className="text-black/45">Decision: </span>{a.appealDecision}</p>}</div> : (
                <ActionForm action={respondAppraisal} className="mt-3 flex gap-2"><input type="hidden" name="id" value={a._id} /><input name="text" placeholder="Respond or appeal this evaluation" /><Submit variant="light">Send</Submit></ActionForm>)}
            </Card>))}
        </div></div></>);
  }

  /* ---------- leader ---------- */
  if (user.role === 'leader') {
    const led = ser(await Project.find({ leader: user._id }).populate('members', 'name').lean());
    const people = [...new Map(led.flatMap((p) => p.members).map((m) => [m._id, m])).values()];
    return (<>
      <PageHeader title="Performance" sub="Evaluate people on approved work. The admin finalizes each appraisal." />
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Card className="h-fit">
          <p className="mb-4 font-medium">New appraisal</p>
          <ActionForm action={createAppraisal} className="space-y-3">
            <Field label="Employee"><select name="employee" required><option value="">Choose…</option>{people.map((m) => <option key={m._id} value={m._id}>{m.name}</option>)}</select></Field>
            <Field label="Period"><input name="period" placeholder="Q4 2026" required /></Field>
            <div className="grid grid-cols-2 gap-3">{SCORE_KEYS.map(([k, l]) => <Field key={k} label={`${l} (1–5)`}><input type="number" name={k} min="1" max="5" defaultValue="3" /></Field>)}</div>
            <Field label="Written feedback"><textarea name="feedback" rows={3} required /></Field>
            <Submit>Send for admin review</Submit>
          </ActionForm>
        </Card>
        <div className="space-y-4">{apps.length === 0 && <Empty>You have not written any appraisals yet.</Empty>}
          {apps.map((a) => <Card key={a._id}><div className="flex items-center justify-between"><p className="font-medium">{a.employee?.name} · {a.period}</p><Badge tone={statusTone(a.status)}>{a.status}</Badge></div><Scores s={a.scores} /><p className="mt-3 text-sm text-black/70">{a.feedback}</p>{a.response && <p className="mt-2 rounded-2xl bg-black/[.04] p-3 text-sm">Employee response: {a.response}</p>}</Card>)}
          {crit.length > 0 && <Card><p className="mb-2 font-medium">Promotion requirements</p>{crit.map((c) => <p key={c._id} className="text-sm text-black/65">{c.position}: {c.minMonths} months, score {c.minScore}+, {c.skills?.join(', ')}</p>)}</Card>}
        </div></div></>);
  }

  /* ---------- admin ---------- */
  const pending = apps.filter((a) => a.status !== 'Finalized'), appeals = apps.filter((a) => a.appealStatus === 'Open'), done = apps.filter((a) => a.status === 'Finalized');
  return (<>
    <PageHeader title="Performance" sub="Finalize appraisals, answer appeals and define the promotion path." />
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card><p className="mb-3 font-medium">Waiting for your review</p>
          {pending.length === 0 && <Empty>No appraisals waiting.</Empty>}
          {pending.map((a) => (<div key={a._id} className="mb-3 rounded-2xl bg-black/[.04] p-4 last:mb-0"><div className="flex justify-between"><p className="font-medium">{a.employee?.name} · {a.period}</p><Badge tone="purple">{avgScore(a.scores).toFixed(1)}/5</Badge></div><p className="text-xs text-black/45">By {a.reviewer?.name}</p><Scores s={a.scores} /><p className="mt-3 text-sm">{a.feedback}</p>
            <ActionForm action={finalizeAppraisal} className="mt-3 flex gap-2"><input type="hidden" name="id" value={a._id} /><input name="note" placeholder="Optional note to the employee" /><Submit>Finalize</Submit></ActionForm></div>))}
        </Card>
        <Card><p className="mb-3 font-medium">Employee responses</p>
          {appeals.length === 0 && <Empty>No open responses.</Empty>}
          {appeals.map((a) => (<div key={a._id} className="mb-3 rounded-2xl bg-black/[.04] p-4 text-sm last:mb-0"><p className="font-medium">{a.employee?.name} · {a.period}</p><p className="mt-1">{a.response}</p>
            <ActionForm action={resolveAppeal} className="mt-3 flex gap-2"><input type="hidden" name="id" value={a._id} /><input name="decision" placeholder="Your decision" required /><Submit>Resolve</Submit></ActionForm></div>))}
        </Card>
        {done[0] && <QuoteCard name={done[0].reviewer?.name} title={`Latest feedback for ${done[0].employee?.name}`} text={done[0].feedback} date={fmt(done[0].createdAt)} />}
      </div>
      <div className="space-y-4">
        <Card><p className="mb-3 font-medium">Promotion requirements</p>
          {crit.length === 0 && <Empty>No positions defined yet.</Empty>}
          {crit.map((c) => (<div key={c._id} className="mb-3 flex items-start justify-between gap-3 rounded-2xl bg-black/[.04] p-4 text-sm last:mb-0"><div><p className="font-medium">{c.position}</p><p className="text-black/60">{c.minMonths} months · score {c.minScore}+ · {c.skills?.join(', ') || 'no required skills'}</p>{c.achievements?.length > 0 && <p className="text-xs text-black/45">{c.achievements.join('; ')}</p>}</div>
            <ActionForm action={deletePromotion}><input type="hidden" name="id" value={c._id} /><Submit variant="light" className="!px-3 !py-1.5 text-xs">Remove</Submit></ActionForm></div>))}
        </Card>
        <Card><p className="mb-4 font-medium">Add or update a position</p>
          <ActionForm action={savePromotion} className="grid gap-3 sm:grid-cols-2">
            <Field label="Position" className="sm:col-span-2"><input name="position" required /></Field>
            <Field label="Minimum experience (months)"><input type="number" name="minMonths" min="0" defaultValue="12" /></Field>
            <Field label="Minimum average score (1–5)"><input type="number" name="minScore" min="0" max="5" step="0.1" defaultValue="3.5" /></Field>
            <Field label="Required skills (comma separated)" className="sm:col-span-2"><input name="skills" /></Field>
            <Field label="Achievements (one per line)" className="sm:col-span-2"><textarea name="achievements" rows={2} /></Field>
            <div className="sm:col-span-2"><Submit>Save position</Submit></div>
          </ActionForm>
          <p className="mt-3 text-xs text-black/50">Scores never promote anyone automatically. Open an employee to promote them yourself.</p>
        </Card>
      </div>
    </div></>);
}
