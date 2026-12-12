import { redirect } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import { ActionForm, Submit } from '@/components/forms';
import { Field } from '@/components/ui';
import { setup } from '../actions';
import { db } from '@/lib/db';
import { User } from '@/lib/models';

export const dynamic = 'force-dynamic';

export default async function Setup() {
  await db();
  if (await User.countDocuments()) redirect('/login');
  return (
    <AuthShell title="Set up Narration" sub="Create the first admin account. You can add everyone else from the Employees page.">
      <ActionForm action={setup} className="space-y-4" keep>
        <Field label="Full name"><input name="name" required /></Field>
        <Field label="Email"><input name="email" type="email" required /></Field>
        <Field label="Password (8+ characters)"><input name="password" type="password" minLength={8} required /></Field>
        <label className="flex items-start gap-2 text-sm text-black/70"><input type="checkbox" name="demo" className="mt-0.5" /><span>Also load demo data: a leader, three team members, a project, tasks and an appraisal. Demo password is <b>Narration@123</b>.</span></label>
        <Submit className="w-full">Create admin</Submit>
      </ActionForm>
    </AuthShell>
  );
}
