import { Project, Task, User, Appraisal, PromotionCriteria, Notification, AuditLog } from './models';
import { promotionProgress } from './promotion';
import { fmt, fmtTime, pct, avgScore, deadlineState, SCORE_KEYS, statusTone, toInput } from './utils';
import { chip, field, opt, E, chatBlock } from './mobilePages';

const same = (a, b) => String(a) === String(b);
const scoreBars = (title, s) => ({ t: 'bars', title, items: SCORE_KEYS.map(([k, l]) => ({ label: l, value: s?.[k] || 0, max: 5, note: `${s?.[k] || 0}/5` })) });

/* ---------------- menu ---------------- */
export async function morePage(user) {
  const unread = await Notification.countDocuments({ user: user._id, read: false });
  const items = [
    { title: 'Performance', sub: user.role === 'member' ? 'Appraisals and promotion path' : user.role === 'leader' ? 'Write appraisals' : 'Finalize appraisals and promotion criteria', href: '/performance' },
    ...(user.role !== 'member' ? [{ title: 'Employees', sub: 'Availability and workload', href: '/employees' }, { title: 'Reports', sub: 'Projects, workload, performance, extensions', href: '/reports' }] : []),
    ...(user.role === 'admin' ? [{ title: 'Audit log', sub: 'Read-only record of activity', href: '/audit' }] : []),
    { title: 'Notifications', sub: unread ? `${unread} unread` : 'All caught up', chips: unread ? [chip(String(unread), 'green')] : [], href: '/notifications' },
    { title: 'Profile', sub: 'Your details and password', href: '/profile' },
  ];
  return { title: 'More', sub: user.name, blocks: [{ t: 'list', items }] };
}

/* ---------------- chat ---------------- */
export async function chatListPage(user) {
  const filter = user.role === 'admin' ? {} : user.role === 'leader' ? { leader: user._id } : { members: user._id };
  const projects = await Project.find(filter).select('code title').lean();
  const items = [...(user.role !== 'member' ? [{ title: 'Management group', sub: 'Admin and project leaders', href: '/chat/management' }] : []), ...projects.map((p) => ({ title: p.title, sub: p.code, href: `/chat/project/${p._id}` }))];
  return { title: 'Chat', sub: 'Task discussions live inside each task', blocks: [{ t: 'list', empty: 'No conversations yet.', items }] };
}

export async function chatPage(user, scope, id) {
  if (scope === 'management') {
    if (user.role === 'member') throw E('Not allowed.', 403);
    return { title: 'Management group', sub: 'Admin and project leaders', scrollEnd: true, blocks: [await chatBlock(user, 'management', null, 'Messages')] };
  }
  const p = await Project.findById(id).catch(() => null);
  if (!p) throw E('Project not found.');
  if (!(user.role === 'admin' || same(p.leader, user._id) || p.members.some((m) => same(m, user._id)))) throw E('Not allowed.', 403);
  return { title: p.title, sub: p.code, scrollEnd: true, blocks: [await chatBlock(user, 'project', p._id, 'Project discussion')] };
}

/* ---------------- performance ---------------- */
export async function performancePage(user) {
  const crit = await PromotionCriteria.find().sort({ minMonths: 1 }).lean();
  const base = () => Appraisal.find().populate('employee', 'name designation').populate('reviewer', 'name').sort({ createdAt: -1 });
  const blocks = [];

  if (user.role === 'member') {
    const apps = await base().where({ employee: user._id, status: 'Finalized' }).lean();
    const avg = apps.length ? apps.reduce((a, x) => a + avgScore(x.scores), 0) / apps.length : 0;
    blocks.push({ t: 'gauge', label: 'Average score', pct: Math.round((avg / 5) * 100), note: apps.length ? `${avg.toFixed(1)} / 5 from ${apps.length} finalized appraisal(s)` : 'Your first appraisal will appear here once it is finalized.' });
    crit.forEach((c) => {
      const pr = promotionProgress(user, apps, c);
      blocks.push({ t: 'list', title: `Path to ${c.position}`, items: [...pr.checks.map((k) => ({ title: k.label, chips: [chip(k.ok ? 'Met' : 'Not yet', k.ok ? 'green' : 'gray')] })), ...(c.achievements || []).map((a) => ({ title: a, sub: 'Reviewed by management' }))] });
    });
    if (!crit.length) blocks.push({ t: 'text', body: 'Promotion requirements have not been published yet.' });
    apps.forEach((a) => {
      blocks.push({ t: 'text', title: `${a.period || 'Appraisal'} · ${fmt(a.createdAt)} · ${avgScore(a.scores).toFixed(1)}/5`, body: [a.feedback, `From ${a.reviewer?.name}`, a.adminNote ? `Admin note: ${a.adminNote}` : '', a.response ? `Your response (${a.appealStatus}): ${a.response}` : '', a.appealDecision ? `Decision: ${a.appealDecision}` : ''].filter(Boolean).join('\n\n') });
      blocks.push(scoreBars(null, a.scores));
      if (!a.response) blocks.push({ t: 'form', action: 'respondAppraisal', hidden: { id: String(a._id) }, fields: [field('text', 'Respond to or appeal this evaluation', 'multiline', { required: true })], submit: 'Send response' });
    });
    return { title: 'Performance', sub: 'Your appraisals and the road to your next role', blocks };
  }

  if (user.role === 'leader') {
    const led = await Project.find({ leader: user._id }).populate('members', 'name').lean();
    const people = [...new Map(led.flatMap((p) => p.members).map((m) => [String(m._id), m])).values()];
    blocks.push({
      t: 'form', title: 'New appraisal', hint: 'Evaluations must rest on approved work. The admin finalizes each one.', action: 'createAppraisal',
      fields: [field('employee', 'Employee', 'select', { required: true, options: [opt('', 'Choose…'), ...people.map((m) => opt(m._id, m.name))] }), field('period', 'Period (e.g. Q4 2026)', 'text', { required: true }),
        ...SCORE_KEYS.map(([k, l]) => field(k, `${l} (1–5)`, 'number', { value: '3' })), field('feedback', 'Written feedback', 'multiline', { required: true })],
      submit: 'Send for admin review',
    });
    const apps = await base().where({ reviewer: user._id }).lean();
    blocks.push({ t: 'list', title: 'Your appraisals', empty: 'You have not written any appraisals yet.', items: apps.map((a) => ({ title: `${a.employee?.name} · ${a.period}`, sub: `${a.feedback}${a.response ? `\nEmployee response: ${a.response}` : ''}`, chips: [chip(a.status, statusTone(a.status === 'Finalized' ? 'Finalized' : 'Pending')), chip(`${avgScore(a.scores).toFixed(1)}/5`, 'purple')] })) });
    if (crit.length) blocks.push({ t: 'list', title: 'Promotion requirements', items: crit.map((c) => ({ title: c.position, sub: `${c.minMonths} months · score ${c.minScore}+ · ${(c.skills || []).join(', ')}` })) });
    return { title: 'Performance', sub: 'Evaluate people on approved work', blocks };
  }

  const apps = await base().lean();
  const pending = apps.filter((a) => a.status !== 'Finalized'), appeals = apps.filter((a) => a.appealStatus === 'Open');
  blocks.push({ t: 'list', title: 'Waiting for your review', empty: 'No appraisals waiting.', items: pending.map((a) => ({ title: `${a.employee?.name} · ${a.period}`, sub: `By ${a.reviewer?.name}\n${SCORE_KEYS.map(([k, l]) => `${l} ${a.scores?.[k]}`).join(' · ')}\n${a.feedback}`, chips: [chip(`${avgScore(a.scores).toFixed(1)}/5`, 'purple')], form: { action: 'finalizeAppraisal', hidden: { id: String(a._id) }, fields: [field('note', 'Optional note to the employee')], submit: 'Finalize' } })) });
  blocks.push({ t: 'list', title: 'Employee responses', empty: 'No open responses.', items: appeals.map((a) => ({ title: `${a.employee?.name} · ${a.period}`, sub: a.response, form: { action: 'resolveAppeal', hidden: { id: String(a._id) }, fields: [field('decision', 'Your decision', 'text', { required: true })], submit: 'Resolve' } })) });
  blocks.push({ t: 'list', title: 'Promotion requirements', empty: 'No positions defined yet.', items: crit.map((c) => ({ title: c.position, sub: `${c.minMonths} months · score ${c.minScore}+ · ${(c.skills || []).join(', ') || 'no required skills'}${c.achievements?.length ? `\n${c.achievements.join('; ')}` : ''}`, form: { action: 'deletePromotion', hidden: { id: String(c._id) }, fields: [], submit: 'Remove', tone: 'red' } })) });
  blocks.push({ t: 'form', title: 'Add or update a position', hint: 'Scores never promote anyone automatically. Open an employee to promote them yourself.', action: 'savePromotion', fields: [field('position', 'Position', 'text', { required: true }), field('minMonths', 'Minimum experience (months)', 'number', { value: '12' }), field('minScore', 'Minimum average score (1–5)', 'decimal', { value: '3.5' }), field('skills', 'Required skills (comma separated)'), field('achievements', 'Achievements (one per line)', 'multiline')], submit: 'Save position' });
  return { title: 'Performance', sub: 'Finalize appraisals and define the promotion path', blocks };
}

/* ---------------- reports ---------------- */
export async function reportsPage(user, f) {
  if (user.role === 'member') throw E('Not allowed.', 403);
  const from = f.from ? new Date(f.from) : null, to = f.to ? new Date(f.to + 'T23:59:59Z') : null;
  const inRange = (d) => (!from || new Date(d) >= from) && (!to || new Date(d) <= to);
  const allProjects = await Project.find(user.role === 'admin' ? {} : { leader: user._id }).populate('leader', 'name').lean();
  const projects = allProjects.filter((p) => (!f.project || same(p._id, f.project)) && inRange(p.endDate));
  const people = await User.find({ active: true, role: { $ne: 'admin' } }).lean();
  const departments = [...new Set(people.map((p) => p.department).filter(Boolean))];
  const scoped = people.filter((p) => (!f.department || p.department === f.department) && (!f.employee || same(p._id, f.employee)));
  const tasks = (await Task.find({ project: { $in: projects.map((p) => p._id) } }).populate('project', 'code').lean()).filter((t) => scoped.some((p) => same(p._id, t.assignee)) && inRange(t.deadline));
  const apps = (await Appraisal.find({ status: 'Finalized', employee: { $in: scoped.map((p) => p._id) } }).lean()).filter((a) => inRange(a.createdAt));
  const open = tasks.filter((t) => t.status !== 'Approved');
  const rows = scoped.map((p) => {
    const mine = tasks.filter((t) => same(t.assignee, p._id)), o = mine.filter((t) => t.status !== 'Approved'), a = apps.filter((x) => same(x.employee, p._id));
    return { ...p, hours: o.reduce((s, t) => s + (t.estimatedHours || 0), 0), done: mine.length - o.length, total: mine.length, late: o.filter((t) => deadlineState(t).label === 'Overdue').length, avg: a.length ? a.reduce((s, x) => s + avgScore(x.scores), 0) / a.length : 0, n: a.length };
  });
  const dep = departments.map((d) => { const r = rows.filter((x) => x.department === d && x.n); return { d, avg: r.length ? r.reduce((s, x) => s + x.avg, 0) / r.length : 0, count: rows.filter((x) => x.department === d).length }; });
  const exts = [...projects.flatMap((p) => p.extensions.map((e) => ({ ...e, where: `${p.code} (project)` }))), ...tasks.flatMap((t) => t.extensions.map((e) => ({ ...e, where: `${t.code} (task)` })))];
  const group = (p) => (p.status === 'Completed' ? 'Completed' : p.status === 'In Progress' ? 'Ongoing' : p.status === 'Delayed' || deadlineState(p).label === 'Overdue' ? 'Delayed' : 'Pending');

  return {
    title: 'Reports', sub: 'Filter by project, department, employee and date range',
    blocks: [
      { t: 'form', title: 'Filters', action: 'nav:/reports', fields: [
        field('project', 'Project', 'select', { value: f.project || '', options: [opt('', 'All'), ...allProjects.map((p) => opt(p._id, `${p.code} ${p.title}`))] }),
        field('department', 'Department', 'select', { value: f.department || '', options: [opt('', 'All'), ...departments.map((d) => opt(d, d))] }),
        field('employee', 'Employee', 'select', { value: f.employee || '', options: [opt('', 'All'), ...people.map((p) => opt(p._id, p.name))] }),
        field('from', 'From', 'date', { value: f.from || '' }), field('to', 'To', 'date', { value: f.to || '' })], submit: 'Apply filters' },
      { t: 'stats', items: [{ label: 'Projects', value: String(projects.length) }, { label: `Tasks approved of ${tasks.length}`, value: String(tasks.length - open.length) }, { label: 'Overdue tasks', value: String(open.filter((t) => deadlineState(t).label === 'Overdue').length) }, { label: 'Employees', value: String(scoped.length) }] },
      { t: 'list', title: 'Project status', empty: 'No projects match.', items: projects.map((p) => ({ title: `${p.code} ${p.title}`, sub: `${p.leader?.name || '—'} · ends ${fmt(p.endDate)}`, chips: [chip(p.status, statusTone(p.status)), chip(group(p)), ], href: `/projects/${p._id}` })) },
      { t: 'list', title: 'Employee workload', empty: 'No employees match.', items: rows.map((r) => ({ title: r.name, sub: `${r.hours}/${r.capacity}h open · done ${r.done}/${r.total} · late ${r.late}`, progress: pct(r.hours, r.capacity), over: r.hours > r.capacity, href: `/employees/${r._id}` })) },
      { t: 'list', title: 'Individual performance', empty: 'No data.', items: rows.map((r) => ({ title: r.name, sub: `${r.department || ''} · ${r.n} appraisal(s)`, chips: r.n ? [chip(`${r.avg.toFixed(1)} / 5`, 'green')] : [] })) },
      { t: 'list', title: 'Department performance', empty: 'No departments yet.', items: dep.map((d) => ({ title: d.d, sub: `${d.count} people`, chips: [chip(d.avg ? d.avg.toFixed(1) : '—')] })) },
      { t: 'list', title: 'Deadline extension history', empty: 'No extensions in this range.', items: exts.map((e) => ({ title: `${e.where}: ${fmt(e.previous)} → ${fmt(e.next)}`, sub: `${e.reason} · requested ${fmt(e.requestedAt)}`, chips: [chip(e.status, e.status === 'Approved' ? 'green' : e.status === 'Rejected' ? 'red' : 'purple')] })) },
    ],
  };
}

/* ---------------- audit, profile, notifications ---------------- */
export async function auditPage(user, q) {
  if (user.role !== 'admin') throw E('Not allowed.', 403);
  const term = (q.q || '').trim();
  const rx = term ? { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } : null;
  const logs = await AuditLog.find(rx ? { $or: [{ action: rx }, { entity: rx }, { detail: rx }] } : {}).sort({ createdAt: -1 }).limit(150).populate('user', 'name').lean();
  return {
    title: 'Audit log', sub: 'Read-only. Nobody can edit or delete these entries.',
    blocks: [{ t: 'form', action: 'nav:/audit', fields: [field('q', 'Filter by action, record or detail', 'text', { value: term })], submit: 'Filter' },
      { t: 'list', empty: 'No entries.', items: logs.map((l) => ({ title: l.action, sub: `${l.user?.name || '—'} · ${l.entity}\n${l.detail || ''}`, right: fmtTime(l.createdAt) })) }],
  };
}

export async function profilePage(user) {
  const logins = await AuditLog.find({ user: user._id, action: { $in: ['login', 'logout'] } }).sort({ createdAt: -1 }).limit(8).lean();
  return {
    title: user.name, sub: `${user.designation || ''} · ${user.department || ''}`, chips: [chip(user.role, user.role === 'admin' ? 'dark' : user.role === 'leader' ? 'purple' : 'green')],
    blocks: [
      { t: 'kv', rows: [['Email', user.email], ['Employee ID', user.employeeId || '—'], ['Joined', fmt(user.joiningDate)], ['Capacity', `${user.capacity}h`], ['Skills', (user.skills || []).join(', ') || '—']] },
      { t: 'form', title: 'Change password', action: 'changePassword', fields: [field('current', 'Current password', 'password', { required: true }), field('next', 'New password (8+ characters)', 'password', { required: true })], submit: 'Update password' },
      { t: 'list', title: 'Recent sign-ins', empty: 'No activity yet.', items: logins.map((l) => ({ title: l.action, right: fmtTime(l.createdAt) })) },
      { t: 'signout' },
    ],
  };
}

const mapHref = (h) => (h === '/messages' ? '/chat/management' : h || undefined);

export async function notificationsPage(user) {
  const items = await Notification.find({ user: user._id }).sort({ createdAt: -1 }).limit(60).lean();
  return {
    title: 'Notifications', sub: 'Assignments, reviews, reminders and messages',
    blocks: [{ t: 'form', action: 'markAllRead', fields: [], submit: 'Mark all as read' },
      { t: 'list', empty: 'Nothing yet. Updates about your work will land here.', items: items.map((n) => ({ title: n.text, sub: fmtTime(n.createdAt), chips: n.read ? [] : [chip('New', 'green')], href: mapHref(n.href) })) }],
  };
}
