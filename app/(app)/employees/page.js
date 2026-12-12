import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { db } from '@/lib/db';
import { User } from '@/lib/models';
import { openHours } from '@/lib/queries';
import { ser, fmt } from '@/lib/utils';
import { PageHeader, Card, Avatar, Badge, Bar, Field } from '@/components/ui';
import { ActionForm, Submit } from '@/components/forms';
import { createEmployee } from '../../actions';

export default async function Employees() {
  const user = await requireUser(['admin', 'leader']);
  await db();
  const people = ser(await User.find().sort({ role: 1, name: 1 }).lean());
  const hours = await openHours(people.map((p) => p._id));
  return (
    <>
      <PageHeader title="Employees" sub="Availability and current workload. Open someone to see their history." />
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-3 md:grid-cols-2">
          {people.map((p) => {
            const h = hours[p._id] || 0;
            return (
              <Link key={p._id} href={`/employees/${p._id}`}>
                <Card className={`h-full ${p.active ? '' : 'opacity-50'}`}>
                  <div className="flex items-center gap-3">
                    <Avatar name={p.name} size={44} tone={p.role === 'leader' ? 'lilac' : 'mint'} />
                    <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name}</p><p className="truncate text-xs text-black/50">{p.designation} · {p.department}</p></div>
                    <Badge tone={p.role === 'admin' ? 'dark' : p.role === 'leader' ? 'purple' : 'green'}>{p.role}</Badge>
                  </div>
                  <div className="mt-4"><div className="mb-1 flex justify-between text-xs text-black/55"><span>{h}h open</span><span>{p.capacity}h capacity</span></div><Bar value={h} max={p.capacity} over={h > p.capacity} /></div>
                  <p className="mt-3 truncate text-xs text-black/45">{p.skills?.join(' · ') || 'No skills listed'} · since {fmt(p.joiningDate)}</p>
                </Card>
              </Link>
            );
          })}
        </div>
        {user.role === 'admin' && (
          <Card className="h-fit">
            <p className="mb-4 font-medium">Register employee</p>
            <ActionForm action={createEmployee} className="space-y-3">
              <Field label="Full name"><input name="name" required /></Field>
              <Field label="Email"><input name="email" type="email" required /></Field>
              <Field label="Temporary password"><input name="password" minLength={8} required /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Role"><select name="role"><option value="member">Team member</option><option value="leader">Project leader</option></select></Field>
                <Field label="Employee ID"><input name="employeeId" placeholder="Auto" /></Field>
                <Field label="Designation"><input name="designation" /></Field>
                <Field label="Department"><input name="department" /></Field>
                <Field label="Capacity (hours)"><input name="capacity" type="number" min="1" defaultValue="40" /></Field>
                <Field label="Joining date"><input name="joiningDate" type="date" /></Field>
              </div>
              <Field label="Skills (comma separated)"><input name="skills" placeholder="React, Node.js" /></Field>
              <Submit>Add employee</Submit>
            </ActionForm>
          </Card>
        )}
      </div>
    </>
  );
}
