import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { Project, User } from '@/lib/models';
import { openHours } from '@/lib/queries';
import { ser, toInput } from '@/lib/utils';
import { PageHeader, Card, Field, Empty } from '@/components/ui';
import { ActionForm, Submit } from '@/components/forms';
import { createTask } from '../../../actions';

export default async function NewTask({ searchParams }) {
  const user = await requireUser(['leader']);
  await db();
  const sp = await searchParams;
  const projects = ser(await Project.find({ leader: user._id, status: { $ne: 'Completed' } }).populate('members', 'name skills capacity designation').lean());
  const p = projects.find((x) => x._id === sp?.project);
  if (!p) return (
    <><PageHeader title="New task" sub="Choose the project first." />
      {projects.length === 0 ? <Empty>You do not lead any open projects.</Empty> : <div className="grid gap-3 md:grid-cols-3">{projects.map((x) => <Link key={x._id} href={`?project=${x._id}`}><Card><p className="text-xs text-black/45">{x.code}</p><p className="font-medium">{x.title}</p></Card></Link>)}</div>}</>);
  const hours = await openHours(p.members.map((m) => m._id));
  return (
    <>
      <PageHeader title="New task" sub={`${p.code} · ${p.title}`} />
      <Card className="max-w-3xl">
        {p.members.length === 0 && <p className="mb-4 rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-900">Add team members to this project before assigning tasks.</p>}
        <ActionForm action={createTask} className="grid gap-4 sm:grid-cols-2" keep>
          <input type="hidden" name="project" value={p._id} />
          <Field label="Title" className="sm:col-span-2"><input name="title" required /></Field>
          <Field label="Description" className="sm:col-span-2"><textarea name="description" rows={3} /></Field>
          <Field label="Expected outcome" className="sm:col-span-2"><input name="expectedOutcome" /></Field>
          <Field label="Assign to (open hours / capacity)"><select name="assignee" required><option value="">Choose…</option>{p.members.map((m) => <option key={m._id} value={m._id}>{m.name} · {hours[m._id] || 0}/{m.capacity}h · {(m.skills || []).slice(0, 3).join(', ')}</option>)}</select></Field>
          <Field label="Estimated hours"><input name="estimatedHours" type="number" min="0" step="0.5" required /></Field>
          <Field label="Priority"><select name="priority" defaultValue="Medium">{['Low', 'Medium', 'High', 'Critical'].map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Start date"><input type="date" name="startDate" defaultValue={toInput(new Date())} /></Field>
          <Field label="Deadline"><input type="date" name="deadline" required /></Field>
          <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" name="override" /> Assign anyway if over capacity</label>
          <div className="sm:col-span-2"><Submit>Create and assign</Submit></div>
        </ActionForm>
      </Card>
    </>
  );
}
