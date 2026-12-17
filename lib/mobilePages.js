// Builds the JSON "screens" the Android app draws. Each builder mirrors a page of the website.
import { Project, Task, User, Message } from './models';
import { openHours } from './queries';
import { promotionProgress } from './promotion';
import { Appraisal, PromotionCriteria } from './models';
import { fmt, fmtTime, pct, avgScore, deadlineState, SCORE_KEYS, statusTone, toInput } from './utils';

export const chip = (text, tone = 'gray') => ({ text: String(text), tone });
export const field = (name, label, type = 'text', extra = {}) => ({ name, label, type, ...extra });
export const opt = (v, l) => ({ v: String(v), l });
export const E = (msg, status = 404) => Object.assign(new Error(msg), { status });
const same = (a, b) => String(a) === String(b);
const kv = (title, rows) => ({ t: 'kv', title, rows: rows.map(([k, v]) => [k, String(v ?? '—')]) });
const extTone = (s) => (s === 'Approved' ? 'green' : s === 'Rejected' ? 'red' : 'purple');

export async function chatBlock(user, scope, ref, title) {
  const filter = scope === 'management' ? { scope } : { scope, ref };
  const msgs = (await Message.find(filter).sort({ createdAt: -1 }).limit(60).populate('sender', 'name').lean()).reverse();
  return {
    t: 'chat', title,
    items: msgs.map((m) => ({ who: m.sender?.name || '—', mine: same(m.sender?._id, user._id), text: m.text || '', time: fmtTime(m.createdAt), files: (m.files || []).map((f) => ({ id: f.id, name: f.name })) })),
    form: { action: 'sendMessage', hidden: { scope, ref: ref ? String(ref) : '' }, fields: [field('text', 'Write a message'), field('file', 'Attach a file', 'file')], submit: 'Send' },
  };
}

const extItems = (kind, id, exts, canDecide) => exts.map((e, i) => ({
  title: `${fmt(e.previous)} → ${fmt(e.next)}`,
  sub: `${e.reason} · requested ${fmt(e.requestedAt)} by ${e.requester?.name || '—'}${e.decidedBy ? ` · decided ${fmt(e.decidedAt)} by ${e.decidedBy.name}` : ''}`,
  chips: [chip(e.status, extTone(e.status))],
  form: e.status === 'Pending' && canDecide(e) ? { action: 'decideExtension', hidden: { kind, id: String(id), index: i }, fields: [], buttons: [{ label: 'Approve', name: 'decision', value: 'approve', tone: 'mint' }, { label: 'Reject', name: 'decision', value: 'reject', tone: 'red' }] } : undefined,
}));

const extRequestForm = (kind, id, current) => ({ t: 'form', title: 'Request a deadline extension', action: 'requestExtension', hidden: { kind, id: String(id) }, fields: [field('newDate', 'New deadline', 'date', { required: true, value: toInput(current) }), field('reason', 'Reason (required)', 'text', { required: true })], submit: 'Request extension' });

/* ---------------- projects ---------------- */
export async function projectsPage(user) {
  const filter = user.role === 'admin' ? {} : user.role === 'leader' ? { leader: user._id } : { members: user._id };
  const projects = await Project.find(filter).populate('leader', 'name').sort({ createdAt: -1 }).lean();
  const tasks = await Task.find({ project: { $in: projects.map((p) => p._id) } }).select('project status').lean();
  const blocks = [];
  if (user.role === 'admin') blocks.push({ t: 'link', text: 'New project', href: '/projects/new' });
  blocks.push({
    t: 'list', empty: 'No projects yet.',
    items: projects.map((p) => {
      const pt = tasks.filter((t) => same(t.project, p._id)), done = pt.filter((t) => t.status === 'Approved').length, ds = deadlineState(p);
      return { title: `${p.code} · ${p.title}`, sub: `Leader: ${p.leader?.name || '—'} · due ${fmt(p.endDate)} · ${done}/${pt.length} tasks approved`, chips: [chip(p.status, statusTone(p.status)), chip(ds.label, ds.tone)], progress: pct(done, pt.length), href: `/projects/${p._id}` };
    }),
  });
  return { title: 'Projects', sub: user.role === 'admin' ? 'Every project in the company' : 'Projects you are part of', blocks };
}

export async function newProjectPage(user) {
  if (user.role !== 'admin') throw E('Only the admin can create projects.', 403);
  const leaders = await User.find({ role: 'leader', active: true }).sort({ name: 1 }).lean();
  return {
    title: 'New project', sub: 'The original end date stays in history forever',
    blocks: [{
      t: 'form', action: 'createProject', hint: leaders.length ? undefined : 'You need a project leader first. Register one from Employees.',
      fields: [field('title', 'Title', 'text', { required: true }), field('description', 'Description', 'multiline'), field('objectives', 'Objectives', 'multiline'),
        field('startDate', 'Start date', 'date', { required: true, value: toInput(new Date()) }), field('endDate', 'Original end date', 'date', { required: true }),
        field('leader', 'Project leader', 'select', { required: true, options: [opt('', 'Choose a leader'), ...leaders.map((l) => opt(l._id, `${l.name} · ${l.designation || ''}`))] }),
        field('deliverables', 'Deliverables (one per line)', 'multiline')],
      submit: 'Create project',
    }],
  };
}

export async function projectPage(user, id) {
  const p = await Project.findById(id).populate('leader', 'name designation').populate('members', 'name designation capacity').populate('extensions.requester extensions.decidedBy', 'name').lean().catch(() => null);
  if (!p) throw E('Project not found.');
  const isLeader = same(p.leader._id, user._id), isAdmin = user.role === 'admin';
  if (!isAdmin && !isLeader && !p.members.some((m) => same(m._id, user._id))) throw E('Not allowed.', 403);
  const tasks = await Task.find({ project: id }).populate('assignee', 'name').sort({ createdAt: 1 }).lean();
  const hours = await openHours(p.members.map((m) => m._id));
  const done = tasks.filter((t) => t.status === 'Approved').length, ds = deadlineState(p);
  const mandatoryOpen = p.deliverables.filter((d) => d.mandatory && d.status !== 'Approved').length;
  const blocks = [];

  if ((isLeader || isAdmin) && p.status !== 'Completed')
    blocks.push({ t: 'form', title: 'Status', action: 'setProjectStatus', hidden: { project: String(p._id) }, fields: [field('status', 'Project status', 'select', { value: p.status, options: ['Not Started', 'In Progress', 'On Hold', 'Delayed'].map((s) => opt(s, s)) })], submit: 'Set status' });
  if (isLeader) blocks.push({ t: 'link', text: 'New task', href: `/tasks/new?project=${p._id}` });
  blocks.push({ t: 'gauge', label: 'Progress', pct: pct(done, tasks.length), note: `${done} of ${tasks.length} tasks approved` });
  blocks.push({ t: 'text', title: 'About', body: [p.description || 'No description.', p.objectives ? `Objectives: ${p.objectives}` : ''].filter(Boolean).join('\n\n') });
  blocks.push({ t: 'list', title: 'Tasks', empty: 'No tasks yet.', items: tasks.map((t) => { const s = deadlineState(t); return { title: t.title, sub: `${t.assignee?.name || '—'} · ${t.estimatedHours}h · due ${fmt(t.deadline)}`, chips: [chip(t.status, statusTone(t.status)), chip(s.label === 'On track' ? t.priority : s.label, s.tone === 'red' ? 'red' : 'gray')], progress: t.progress, href: `/tasks/${t._id}` }; }) });

  blocks.push({
    t: 'list', title: 'Deliverables', empty: 'No deliverables were defined.',
    items: p.deliverables.map((d) => {
      let form;
      if (isLeader && ['Pending', 'Rejected'].includes(d.status)) form = { action: 'submitDeliverable', hidden: { project: String(p._id), deliverable: String(d._id) }, fields: [field('note', 'Note / stakeholder validation'), field('files', 'Evidence files', 'files')], submit: d.status === 'Rejected' ? 'Resubmit' : 'Submit to admin' };
      if (isAdmin && d.status === 'Submitted') form = { action: 'reviewDeliverable', hidden: { project: String(p._id), deliverable: String(d._id) }, fields: [field('feedback', 'Feedback (required to reject)')], buttons: [{ label: 'Approve', name: 'decision', value: 'approve', tone: 'mint' }, { label: 'Reject', name: 'decision', value: 'reject', tone: 'red' }] };
      return { title: d.title + (d.mandatory ? '' : ' (optional)'), sub: [d.note, d.feedback ? `Admin feedback: ${d.feedback}` : ''].filter(Boolean).join('\n'), chips: [chip(d.status, statusTone(d.status))], files: (d.files || []).map((f) => ({ id: f.id, name: f.name })), form };
    }),
  });
  if (isAdmin && p.status !== 'Completed')
    blocks.push({ t: 'form', action: 'closeProject', hidden: { project: String(p._id) }, hint: mandatoryOpen ? `${mandatoryOpen} mandatory deliverable(s) still need approval.` : 'All mandatory deliverables are approved.', fields: [], submit: 'Close project' });

  blocks.push(kv('Deadline', [['Original', fmt(p.originalEndDate)], ['Current', fmt(p.endDate)]]));
  blocks.push({ t: 'list', title: 'Deadline history', empty: 'No extensions. The original deadline still stands.', items: extItems('project', p._id, p.extensions, () => isAdmin) });
  if ((isLeader || isAdmin) && p.status !== 'Completed') blocks.push(extRequestForm('project', p._id, p.endDate));

  blocks.push({
    t: 'list', title: 'Team', empty: 'No members yet.',
    items: p.members.map((m) => {
      const h = hours[String(m._id)] || 0;
      return { title: m.name, sub: `${m.designation || ''} · ${h}/${m.capacity}h open`, progress: pct(h, m.capacity), over: h > m.capacity, href: user.role === 'member' ? undefined : `/employees/${m._id}`, form: isLeader ? { action: 'removeMember', hidden: { project: String(p._id), user: String(m._id) }, fields: [], submit: 'Remove from project', tone: 'red' } : undefined };
    }),
  });
  if (isLeader) {
    const pool = await User.find({ role: 'member', active: true, _id: { $nin: p.members.map((m) => m._id) } }).sort({ name: 1 }).lean();
    const ph = await openHours(pool.map((m) => m._id));
    blocks.push({ t: 'form', title: 'Add an available employee', action: 'addMember', hidden: { project: String(p._id) }, fields: [field('user', 'Employee (open hours / capacity)', 'select', { required: true, options: [opt('', 'Choose…'), ...pool.map((m) => opt(m._id, `${m.name} · ${ph[String(m._id)] || 0}/${m.capacity}h · ${(m.skills || []).slice(0, 2).join(', ')}`))] })], submit: 'Add to team' });
  }
  blocks.push(await chatBlock(user, 'project', p._id, 'Project discussion'));
  return { title: p.title, sub: `${p.code} · Led by ${p.leader.name} · ${fmt(p.startDate)} to ${fmt(p.endDate)}`, chips: [chip(p.status, statusTone(p.status)), chip(ds.label, ds.tone)], blocks };
}

/* ---------------- tasks ---------------- */
export async function newTaskPage(user, q) {
  if (user.role !== 'leader') throw E('Only project leaders create tasks.', 403);
  const projects = await Project.find({ leader: user._id, status: { $ne: 'Completed' } }).populate('members', 'name skills capacity').lean();
  const p = projects.find((x) => same(x._id, q.project));
  if (!p) return { title: 'New task', sub: 'Choose the project first', blocks: [{ t: 'list', empty: 'You do not lead any open projects.', items: projects.map((x) => ({ title: x.title, sub: x.code, href: `/tasks/new?project=${x._id}` })) }] };
  const hours = await openHours(p.members.map((m) => m._id));
  return {
    title: 'New task', sub: `${p.code} · ${p.title}`,
    blocks: [{
      t: 'form', action: 'createTask', hidden: { project: String(p._id) }, hint: p.members.length ? undefined : 'Add team members to this project before assigning tasks.',
      fields: [field('title', 'Title', 'text', { required: true }), field('description', 'Description', 'multiline'), field('expectedOutcome', 'Expected outcome'),
        field('assignee', 'Assign to (open hours / capacity)', 'select', { required: true, options: [opt('', 'Choose…'), ...p.members.map((m) => opt(m._id, `${m.name} · ${hours[String(m._id)] || 0}/${m.capacity}h · ${(m.skills || []).slice(0, 3).join(', ')}`))] }),
        field('estimatedHours', 'Estimated hours', 'decimal', { required: true }),
        field('priority', 'Priority', 'select', { value: 'Medium', options: ['Low', 'Medium', 'High', 'Critical'].map((x) => opt(x, x)) }),
        field('startDate', 'Start date', 'date', { value: toInput(new Date()) }), field('deadline', 'Deadline', 'date', { required: true }),
        field('override', 'Assign anyway if over capacity', 'checkbox')],
      submit: 'Create and assign',
    }],
  };
}

export async function taskPage(user, id) {
  const t = await Task.findById(id).populate('assignee', 'name capacity').populate('project', 'code title leader members').populate('extensions.requester extensions.decidedBy history.by concerns.by', 'name').lean().catch(() => null);
  if (!t) throw E('Task not found.');
  const isLeader = same(t.project.leader, user._id), isAdmin = user.role === 'admin', isMine = same(t.assignee?._id, user._id);
  if (!isLeader && !isAdmin && !isMine) throw E('Not allowed.', 403);
  const s = deadlineState(t), last = t.submissions[t.submissions.length - 1];
  const blocks = [];
  blocks.push(kv(null, [['Assigned to', t.assignee?.name], ['Estimated', `${t.estimatedHours}h`], ['Start', fmt(t.startDate)], ['Deadline', fmt(t.deadline)]]));
  if (t.description || t.expectedOutcome) blocks.push({ t: 'text', body: [t.description, t.expectedOutcome ? `Expected outcome: ${t.expectedOutcome}` : ''].filter(Boolean).join('\n\n') });
  blocks.push({ t: 'bars', items: [{ label: 'Progress', value: t.progress, max: 100, note: `${t.progress}%` }] });

  if (isMine && !['Submitted', 'Approved'].includes(t.status))
    blocks.push({ t: 'form', title: 'Update progress', action: 'updateProgress', hidden: { task: String(t._id) }, fields: [field('progress', 'Progress (%)', 'number', { value: String(t.progress) })], submit: 'Save progress' });
  if (isMine && ['To Do', 'In Progress', 'Rejected'].includes(t.status))
    blocks.push({ t: 'form', title: t.status === 'Rejected' ? 'Fix and resubmit' : 'Submit for verification', tone: 'soft', hint: t.status === 'Rejected' && last?.feedback ? `Feedback: ${last.feedback}` : undefined, action: 'submitTask', hidden: { task: String(t._id) }, fields: [field('note', 'What did you do?', 'multiline'), field('files', 'Evidence (documents, images; 4 MB each)', 'files')], submit: 'Mark complete and submit' });
  if (isLeader && t.status === 'Submitted' && last)
    blocks.push({ t: 'form', title: `Review version ${last.version}`, tone: 'mint', hint: [last.note, (last.files || []).length ? `Files: ${last.files.map((f) => f.name).join(', ')}` : ''].filter(Boolean).join('\n'), files: (last.files || []).map((f) => ({ id: f.id, name: f.name })), action: 'reviewTask', hidden: { task: String(t._id) }, fields: [field('feedback', 'Feedback (required to reject)', 'multiline')], buttons: [{ label: 'Approve', name: 'decision', value: 'approve', tone: 'dark' }, { label: 'Reject', name: 'decision', value: 'reject', tone: 'red' }] });

  blocks.push({ t: 'list', title: 'Submissions and reviews', empty: 'Nothing submitted yet.', items: [...t.submissions].reverse().map((x) => ({ title: `Version ${x.version} · ${fmtTime(x.submittedAt)}`, sub: [x.note, x.feedback ? `Feedback: ${x.feedback}` : ''].filter(Boolean).join('\n'), chips: [chip(x.status, statusTone(x.status))], files: (x.files || []).map((f) => ({ id: f.id, name: f.name })) })) });

  blocks.push(kv('Deadline', [['Original', fmt(t.originalDeadline)], ['Current', fmt(t.deadline)]]));
  blocks.push({ t: 'list', title: 'Deadline history', empty: 'No extensions.', items: extItems('task', t._id, t.extensions, (e) => isAdmin || (isLeader && same(e.requester?._id, t.assignee?._id))) });
  if (t.status !== 'Approved') blocks.push(extRequestForm('task', t._id, t.deadline));

  blocks.push({ t: 'list', title: 'Concerns and questions', empty: 'None raised.', items: t.concerns.map((c) => ({ title: c.text, sub: `${c.by?.name || '—'} · ${fmtTime(c.at)}`, chips: c.resolved ? [chip('Resolved', 'green')] : [], form: !c.resolved && isLeader ? { action: 'resolveConcern', hidden: { task: String(t._id), concern: String(c._id) }, fields: [], submit: 'Mark resolved' } : undefined })) });
  if (isMine && t.status !== 'Approved') blocks.push({ t: 'form', title: 'Raise a concern', action: 'raiseConcern', hidden: { task: String(t._id) }, fields: [field('text', 'Workload concern or question', 'multiline', { required: true })], submit: 'Send to leader' });

  if (isLeader && t.status !== 'Approved') {
    const team = await User.find({ _id: { $in: t.project.members } }).select('name').lean();
    blocks.push({ t: 'form', title: 'Reassign', action: 'reassignTask', hidden: { task: String(t._id) }, fields: [field('assignee', 'New owner', 'select', { value: String(t.assignee?._id), options: team.map((m) => opt(m._id, m.name)) }), field('reason', 'Reason (required)', 'text', { required: true }), field('override', 'Assign anyway if over capacity', 'checkbox')], submit: 'Reassign task' });
  }
  blocks.push({ t: 'list', title: 'Assignment history', items: t.history.map((h) => ({ title: h.text, sub: `${h.by?.name || '—'} · ${fmtTime(h.at)}` })) });
  blocks.push(await chatBlock(user, 'task', t._id, 'Task discussion'));
  return { title: t.title, sub: `${t.code} · ${t.project.code} ${t.project.title}`, chips: [chip(t.status, statusTone(t.status)), chip(s.label, s.tone), chip(`${t.priority} priority`)], blocks };
}

/* ---------------- employees ---------------- */
export async function employeesPage(user) {
  if (user.role === 'member') throw E('Not allowed.', 403);
  const people = await User.find().sort({ role: 1, name: 1 }).lean();
  const hours = await openHours(people.map((p) => p._id));
  const blocks = [];
  if (user.role === 'admin') blocks.push({ t: 'link', text: 'Register employee', href: '/employees/new' });
  blocks.push({ t: 'list', items: people.map((p) => { const h = hours[String(p._id)] || 0; return { title: p.name, sub: `${p.designation || ''} · ${p.department || ''}\n${h}h open of ${p.capacity}h · ${(p.skills || []).join(', ') || 'no skills listed'}`, chips: [chip(p.role, p.role === 'admin' ? 'dark' : p.role === 'leader' ? 'purple' : 'green'), ...(p.active ? [] : [chip('Inactive', 'red')])], progress: pct(h, p.capacity), over: h > p.capacity, href: `/employees/${p._id}` }; }) });
  return { title: 'Employees', sub: 'Availability and current workload', blocks };
}

export function newEmployeePage(user) {
  if (user.role !== 'admin') throw E('Only the admin can register employees.', 403);
  return {
    title: 'Register employee', blocks: [{
      t: 'form', action: 'createEmployee',
      fields: [field('name', 'Full name', 'text', { required: true }), field('email', 'Email', 'email', { required: true }), field('password', 'Temporary password (8+ characters)', 'password', { required: true }),
        field('role', 'Role', 'select', { options: [opt('member', 'Team member'), opt('leader', 'Project leader')] }), field('employeeId', 'Employee ID (blank = automatic)'), field('designation', 'Designation'), field('department', 'Department'),
        field('capacity', 'Capacity (hours of open work)', 'number', { value: '40' }), field('joiningDate', 'Joining date', 'date', { value: toInput(new Date()) }), field('skills', 'Skills (comma separated)')],
      submit: 'Add employee',
    }],
  };
}

export async function employeePage(user, id) {
  if (user.role === 'member') throw E('Not allowed.', 403);
  const e = await User.findById(id).select('-passwordHash').lean().catch(() => null);
  if (!e) throw E('Employee not found.');
  const tasks = await Task.find({ assignee: id }).populate('project', 'title code').sort({ createdAt: -1 }).lean();
  const apps = await Appraisal.find({ employee: id, status: 'Finalized' }).sort({ createdAt: -1 }).lean();
  const crit = await PromotionCriteria.find().lean();
  const hours = tasks.filter((t) => t.status !== 'Approved').reduce((a, t) => a + (t.estimatedHours || 0), 0);
  const avg = apps.length ? apps.reduce((a, x) => a + avgScore(x.scores), 0) / apps.length : 0;
  const blocks = [
    kv(null, [['Email', e.email], ['Employee ID', e.employeeId], ['Department', e.department], ['Joined', fmt(e.joiningDate)], ['Skills', (e.skills || []).join(', ') || '—'], ['Average score', apps.length ? `${avg.toFixed(1)} / 5 (${apps.length} appraisal${apps.length > 1 ? 's' : ''})` : '—']]),
    { t: 'bars', title: 'Workload', items: [{ label: 'Open work', value: hours, max: e.capacity, note: `${hours}/${e.capacity}h`, over: hours > e.capacity }] },
    { t: 'list', title: 'Work history', empty: 'No tasks assigned yet.', items: tasks.map((t) => ({ title: t.title, sub: `${t.project?.code} · ${t.project?.title} · due ${fmt(t.deadline)}`, chips: [chip(t.status, statusTone(t.status))], href: `/tasks/${t._id}` })) },
  ];
  blocks.push({
    t: 'list', title: 'Promotion progress', empty: 'No promotion criteria defined yet.',
    items: crit.map((c) => {
      const pr = promotionProgress(e, apps, c);
      return { title: c.position, sub: [...pr.checks.map((k) => `${k.ok ? '✓' : '○'} ${k.label}`), c.achievements?.length ? `Also reviewed by management: ${c.achievements.join('; ')}` : ''].filter(Boolean).join('\n'), chips: [chip(pr.eligible ? 'Meets criteria' : `${pr.done}/${pr.total} met`, pr.eligible ? 'green' : 'gray')], form: user.role === 'admin' ? { action: 'promote', hidden: { user: String(e._id), position: c.position }, fields: [], submit: `Promote to ${c.position}` } : undefined };
    }),
  });
  if (e.promotions?.length) blocks.push({ t: 'text', title: 'Promotion history', body: e.promotions.map((p) => `${p.position} (${fmt(p.date)})`).join('\n') });
  if (user.role === 'admin')
    blocks.push({ t: 'form', title: 'Edit profile', action: 'updateEmployee', hidden: { id: String(e._id) }, fields: [field('designation', 'Designation', 'text', { value: e.designation || '' }), field('department', 'Department', 'text', { value: e.department || '' }), field('role', 'Role', 'select', { value: e.role, options: [opt('member', 'Team member'), opt('leader', 'Project leader'), opt('admin', 'Admin')] }), field('capacity', 'Capacity (hours)', 'number', { value: String(e.capacity) }), field('skills', 'Skills', 'text', { value: (e.skills || []).join(', ') }), field('active', 'Account active', 'checkbox', { value: e.active ? 'true' : '' })], submit: 'Save changes' });
  return { title: e.name, sub: `${e.designation || 'No designation'} · ${e.employeeId || ''}`, chips: [chip(e.role, e.role === 'admin' ? 'dark' : e.role === 'leader' ? 'purple' : 'green')], blocks };
}
