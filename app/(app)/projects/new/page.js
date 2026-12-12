import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { User } from '@/lib/models';
import { ser } from '@/lib/utils';
import { PageHeader, Card, Field } from '@/components/ui';
import { ActionForm, Submit } from '@/components/forms';
import { createProject } from '../../../actions';

export default async function NewProject() {
  await requireUser(['admin']);
  await db();
  const leaders = ser(await User.find({ role: 'leader', active: true }).sort({ name: 1 }).lean());
  return (
    <>
      <PageHeader title="New project" sub="The project ID is generated for you. The original end date is kept in history forever." />
      <Card className="max-w-3xl">
        {leaders.length === 0 && <p className="mb-4 rounded-2xl bg-amber-100 px-4 py-3 text-sm text-amber-900">You need a project leader first. Register one from Employees, or change an employee’s role to Project leader.</p>}
        <ActionForm action={createProject} className="grid gap-4 sm:grid-cols-2" keep>
          <Field label="Title" className="sm:col-span-2"><input name="title" required /></Field>
          <Field label="Description" className="sm:col-span-2"><textarea name="description" rows={3} /></Field>
          <Field label="Objectives" className="sm:col-span-2"><textarea name="objectives" rows={2} /></Field>
          <Field label="Start date"><input type="date" name="startDate" required /></Field>
          <Field label="Original end date"><input type="date" name="endDate" required /></Field>
          <Field label="Project leader" className="sm:col-span-2"><select name="leader" required><option value="">Choose a leader</option>{leaders.map((l) => <option key={l._id} value={l._id}>{l.name} · {l.designation}</option>)}</select></Field>
          <Field label="Deliverables (one per line)" className="sm:col-span-2"><textarea name="deliverables" rows={4} placeholder={'Design system\nReporting module'} /></Field>
          <div className="sm:col-span-2"><Submit>Create project</Submit></div>
        </ActionForm>
      </Card>
    </>
  );
}
