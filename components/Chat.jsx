import { Message } from '@/lib/models';
import { ser, fmtTime, cn } from '@/lib/utils';
import { Card, Avatar, FileLinks, Empty } from './ui';
import { ActionForm, Submit } from './forms';
import { sendMessage } from '@/app/actions';

export default async function Chat({ scope, refId, user, title }) {
  const filter = scope === 'management' ? { scope } : { scope, ref: refId };
  const msgs = ser(await Message.find(filter).sort({ createdAt: -1 }).limit(60).populate('sender', 'name').lean()).reverse();
  return (
    <Card>
      <p className="mb-3 font-medium">{title}</p>
      <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
        {msgs.length === 0 && <Empty>No messages yet. Say hello.</Empty>}
        {msgs.map((m) => {
          const mine = m.sender?._id === user._id;
          return (
            <div key={m._id} className={cn('flex gap-2', mine && 'flex-row-reverse')}>
              <Avatar name={m.sender?.name} size={30} tone={mine ? 'dark' : 'mint'} />
              <div className={cn('max-w-[78%] rounded-2xl px-4 py-2 text-sm', mine ? 'bg-ink text-white' : 'bg-black/[.06]')}>
                <p className={cn('text-[11px]', mine ? 'text-white/55' : 'text-black/45')}>{m.sender?.name} · {fmtTime(m.createdAt)}</p>
                {m.text && <p className="mt-0.5 whitespace-pre-wrap">{m.text}</p>}
                <FileLinks files={m.files} />
              </div>
            </div>
          );
        })}
      </div>
      <ActionForm action={sendMessage} className="mt-4 flex flex-wrap items-center gap-2">
        <input type="hidden" name="scope" value={scope} /><input type="hidden" name="ref" value={refId || ''} />
        <input name="text" placeholder="Write a message" className="!w-auto min-w-0 flex-1 !bg-black/[.05]" autoComplete="off" />
        <input type="file" name="file" className="!w-44 !bg-black/[.05]" />
        <Submit>Send</Submit>
      </ActionForm>
    </Card>
  );
}
