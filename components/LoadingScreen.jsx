import Image from 'next/image';

function Skeleton({ className = '' }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-2xl bg-black/10 motion-reduce:animate-none ${className}`} />;
}

export default function LoadingScreen({ variant = 'page' }) {
  if (variant === 'auth') {
    return (
      <main className="flex min-h-screen items-center justify-center p-4" role="status" aria-label="Loading page">
        <div className="flex flex-col items-center rounded-[2.25rem]  px-12 py-10 text-center">
          <Image src="/narration-loader.gif" alt="" width={96} height={64} unoptimized priority />
          
        </div>
      </main>
    );
  }

  return (
    <section className="space-y-5" role="status" aria-label="Loading page">
      <div className="mb-6 flex items-start justify-between gap-4 md:pr-40">
        <div className="w-full space-y-2">
          <Skeleton className="h-9 w-48 max-w-full" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </div>
        <Skeleton className="hidden h-10 w-28 shrink-0 sm:block" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Skeleton className="h-56" />
          <Skeleton className="h-64" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-40" />
          <Skeleton className="h-56" />
        </div>
      </div>
      <span className="sr-only">Loading page content…</span>
    </section>
  );
}