import { requireUser } from '@/lib/auth';
import { AuditLog } from '@/lib/models';
import { PageHeader, Card, Field, Empty } from '@/components/ui';
import { ProfileCard, LabelsCard } from '@/components/widgets';
import { ActionForm, Submit } from '@/components/forms';
import { changePassword } from '../../actions';
import { ser, fmtTime, fmt } from '@/lib/utils';

export default async function Profile() {
  const user = await requireUser();
  const logins = ser(await AuditLog.find({ user: user._id, action: { $in: ['login', 'logout'] } }).sort({ createdAt: -1 }).limit(8).lean());
  return (
    <>
      <PageHeader title="Your profile" sub={`Joined ${fmt(user.joiningDate)}`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4"><ProfileCard user={user} /><LabelsCard title="Skills" labels={user.skills || []} /></div>
        <Card><p className="mb-4 font-medium">Change password</p>
          <ActionForm action={changePassword} className="space-y-3">
            <Field label="Current password"><input name="current" type="password" required /></Field>
            <Field label="New password"><input name="next" type="password" minLength={8} required /></Field>
            <Submit>Update password</Submit>
          </ActionForm>
        </Card>
        <Card><p className="mb-3 font-medium">Recent sign-ins</p>
          {logins.length === 0 ? <Empty>No activity yet.</Empty> : logins.map((l) => <p key={l._id} className="flex justify-between border-b border-black/10 py-2 text-sm"><span className="capitalize">{l.action}</span><span className="text-black/50">{fmtTime(l.createdAt)}</span></p>)}
        </Card>
      </div>
    </>
  );
}
