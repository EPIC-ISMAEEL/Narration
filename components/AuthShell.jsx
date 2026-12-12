import Image from 'next/image';

export default function AuthShell({ title, sub, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-[2.25rem] bg-paper md:grid-cols-2">
        <div className="relative hidden flex-col justify-between bg-ink p-8 text-white md:flex">
          <Image src="/logo-white.png" alt="Narration" width={56} height={56} priority />
          <div>
            <p className="text-4xl font-semibold leading-tight">Clear work.<br />Fair growth.</p>
            <p className="mt-3 max-w-xs text-sm text-white/60">Assign by skill and capacity, verify what gets done, and show everyone the road to promotion.</p>
          </div>
          <div className="flex gap-2"><span className="h-10 w-10 rounded-2xl bg-mint" /><span className="h-10 w-10 rounded-2xl bg-lilac" /><span className="h-10 flex-1 rounded-2xl bg-white/10" /></div>
        </div>
        <div className="p-8 md:p-10">
          <Image src="/logo.png" alt="" width={36} height={36} className="mb-6 md:hidden" />
          <h1 className="text-3xl font-semibold">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-black/55">{sub}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
