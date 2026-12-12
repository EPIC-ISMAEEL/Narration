'use client';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Users, FolderKanban, CheckSquare, MessageSquare, Award, BarChart3, ScrollText, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { logout } from '@/app/actions';

const NAV = [
  ['/dashboard', 'Dashboard', LayoutGrid, ['admin', 'leader', 'member']],
  ['/employees', 'Employees', Users, ['admin', 'leader']],
  ['/projects', 'Projects', FolderKanban, ['admin', 'leader', 'member']],
  ['/tasks', 'Tasks', CheckSquare, ['admin', 'leader', 'member']],
  ['/messages', 'Messages', MessageSquare, ['admin', 'leader', 'member']],
  ['/performance', 'Performance', Award, ['admin', 'leader', 'member']],
  ['/reports', 'Reports', BarChart3, ['admin', 'leader']],
  ['/audit', 'Audit log', ScrollText, ['admin']],
];

export default function Sidebar({ role }) {
  const path = usePathname();
  return (
    <aside className="flex shrink-0 items-center gap-1 overflow-x-auto rounded-[1.75rem] bg-ink p-2 md:sticky md:top-4 md:h-[calc(100vh-3.5rem)] md:w-[4.5rem] md:flex-col md:gap-2 md:overflow-visible md:py-5">
      <Link href="/dashboard" className="mx-1 shrink-0 md:mx-0 md:mb-4" title="Narration">
        <Image src="/logo-white.png" alt="Narration" width={34} height={34} priority />
      </Link>
      <nav className="flex flex-1 items-center gap-1 md:flex-col md:gap-2">
        {NAV.filter((n) => n[3].includes(role)).map(([href, label, Icon]) => {
          const on = path === href || path.startsWith(href + '/');
          return (
            <Link key={href} href={href} title={label} aria-label={label} className={cn('flex h-11 w-11 items-center justify-center rounded-2xl transition', on ? 'bg-white text-ink' : 'text-white/60 hover:bg-white/10 hover:text-white')}>
              <Icon size={20} strokeWidth={1.8} />
            </Link>
          );
        })}
      </nav>
      <form action={logout}>
        <button title="Sign out" aria-label="Sign out" className="flex h-11 w-11 items-center justify-center rounded-2xl text-white/60 hover:bg-white/10 hover:text-white"><LogOut size={20} strokeWidth={1.8} /></button>
      </form>
    </aside>
  );
}
