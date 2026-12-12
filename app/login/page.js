import Link from 'next/link';
import AuthShell from '@/components/AuthShell';
import { ActionForm, Submit } from '@/components/forms';
import { Field } from '@/components/ui';
import { login } from '../actions';
import { db } from '@/lib/db';
import { User } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function Login() {
  if (await getUser().catch(() => null)) redirect('/dashboard');
  let fresh = false, dbError = '';
  try { await db(); fresh = (await User.countDocuments()) === 0; } catch (e) { dbError = e.message; }
  return (
    <AuthShell title="Welcome back" sub="Sign in to see your work and your team.">
      {dbError && <p className="mb-4 rounded-2xl bg-red-100 px-4 py-3 text-sm text-red-800">{dbError}</p>}
      <ActionForm action={login} className="space-y-4" keep>
        <Field label="Email or username"><input name="email" autoComplete="username" required autoFocus /></Field>
        <Field label="Password"><input name="password" type="password" autoComplete="current-password" required /></Field>
        <Submit className="w-full">Sign in</Submit>
      </ActionForm>
      {fresh && <p className="mt-6 text-sm text-black/60">No accounts yet. <Link href="/setup" className="font-medium text-ink underline">Create the admin account</Link></p>}
    </AuthShell>
  );
}
