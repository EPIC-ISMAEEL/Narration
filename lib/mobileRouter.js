import { chatListPage, chatPage, performancePage, reportsPage, auditPage, profilePage, notificationsPage, morePage } from './mobilePages2';
import { projectsPage, newProjectPage, projectPage, newTaskPage, taskPage, employeesPage, newEmployeePage, employeePage, E } from './mobilePages';

const ID = '([a-f0-9]{24})';

export async function buildPage(user, rawPath) {
  const url = new URL(rawPath || '/', 'http://app');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  const q = Object.fromEntries(url.searchParams);
  let m;
  if (p === '/more') return morePage(user);
  if (p === '/projects') return projectsPage(user);
  if (p === '/projects/new') return newProjectPage(user);
  if ((m = p.match(new RegExp(`^/projects/${ID}$`)))) return projectPage(user, m[1]);
  if (p === '/tasks/new') return newTaskPage(user, q);
  if ((m = p.match(new RegExp(`^/tasks/${ID}$`)))) return taskPage(user, m[1]);
  if (p === '/employees') return employeesPage(user);
  if (p === '/employees/new') return newEmployeePage(user);
  if ((m = p.match(new RegExp(`^/employees/${ID}$`)))) return employeePage(user, m[1]);
  if (p === '/chat') return chatListPage(user);
  if (p === '/chat/management') return chatPage(user, 'management');
  if ((m = p.match(new RegExp(`^/chat/project/${ID}$`)))) return chatPage(user, 'project', m[1]);
  if (p === '/performance') return performancePage(user);
  if (p === '/reports') return reportsPage(user, q);
  if (p === '/audit') return auditPage(user, q);
  if (p === '/profile') return profilePage(user);
  if (p === '/notifications') return notificationsPage(user);
  throw E('Page not found.');
}
