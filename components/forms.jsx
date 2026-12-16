'use client';
import { createContext, useContext, useActionState, useEffect, useRef, startTransition } from 'react';
import { cn } from '@/lib/utils';

const Pending = createContext(false);

// Wraps a server action: shows errors/warnings inline, keeps typed values on failure, clears on success.
export function ActionForm({ action, children, className, keep, confirm }) {
  const [state, run, pending] = useActionState(action, {});
  const ref = useRef(null);
  useEffect(() => { if (state?.ok !== undefined && !keep) ref.current?.reset(); }, [state, keep]);
  return (
    <form ref={ref} className={className} onSubmit={(e) => { e.preventDefault(); if (confirm && !window.confirm(confirm)) return; const fd = new FormData(e.currentTarget); startTransition(() => run(fd)); }}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {state?.error && <p className="mt-3 rounded-2xl bg-red-100 px-4 py-2 text-sm text-red-800">{state.error}</p>}
      {state?.warning && <p className="mt-3 rounded-2xl bg-amber-100 px-4 py-2 text-sm text-amber-900">{state.warning}</p>}
      {state?.ok ? <p className="mt-3 rounded-2xl bg-mint px-4 py-2 text-sm">{state.ok}</p> : null}
    </form>
  );
}

export function Submit({ children, variant = 'dark', className, name, value }) {
  const pending = useContext(Pending);
  const styles = { dark: 'bg-ink text-white', light: 'bg-white text-ink ring-1 ring-black/10', mint: 'bg-mint text-ink', red: 'bg-red-100 text-red-800' };
  return (
    <button name={name} value={value} disabled={pending} className={cn('rounded-full px-5 py-2.5 text-sm font-medium transition active:scale-[.98] disabled:opacity-50', styles[variant], className)}>
      {pending ? 'Working…' : children}
    </button>
  );
}
