import { Card, Badge, Field, Empty } from './ui';
import { ActionForm, Submit } from './forms';
import { requestExtension, decideExtension } from '@/app/actions';
import { fmt, toInput } from '@/lib/utils';

// Shows full deadline history (FR-55, FR-56, FR-61) with request and decision controls.
export default function Extensions({ kind, id, original, current, extensions, canRequest, canDecide }) {
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="font-medium">Deadline history</p><p className="text-xs text-black/55">Original {fmt(original)} · Current <b>{fmt(current)}</b></p></div>
      {extensions.length === 0 ? <Empty>No extensions. The original deadline still stands.</Empty> : (
        <div className="space-y-3">
          {extensions.map((e, i) => (
            <div key={e._id || i} className="rounded-2xl bg-black/[.04] p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{fmt(e.previous)} → <b>{fmt(e.next)}</b></span>
                <Badge tone={e.status === 'Approved' ? 'green' : e.status === 'Rejected' ? 'red' : 'purple'}>{e.status}</Badge>
              </div>
              <p className="mt-1 text-black/70">{e.reason}</p>
              <p className="mt-1 text-xs text-black/45">Requested {fmt(e.requestedAt)} by {e.requester?.name || '—'}{e.decidedBy ? ` · decided ${fmt(e.decidedAt)} by ${e.decidedBy.name}` : ''}</p>
              {e.status === 'Pending' && canDecide[i] && (
                <ActionForm action={decideExtension} className="mt-2 flex gap-2">
                  <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="index" value={i} />
                  <Submit name="decision" value="approve" variant="mint">Approve</Submit><Submit name="decision" value="reject" variant="red">Reject</Submit>
                </ActionForm>
              )}
            </div>
          ))}
        </div>
      )}
      {canRequest && (
        <ActionForm action={requestExtension} className="mt-4 grid gap-3 border-t border-black/10 pt-4 sm:grid-cols-[160px_1fr_auto] sm:items-end">
          <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
          <Field label="New deadline"><input type="date" name="newDate" min={toInput(current)} required /></Field>
          <Field label="Reason (required)"><input name="reason" required /></Field>
          <Submit variant="light">Request extension</Submit>
        </ActionForm>
      )}
    </Card>
  );
}
