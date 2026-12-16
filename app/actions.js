'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { db } from '@/lib/db';
import { User, Project, Task, Message, Appraisal, PromotionCriteria, Notification, AuditLog, FileDoc } from '@/lib/models';
import { getUser, createSession, destroySession } from '@/lib/auth';
import { loadCheck } from '@/lib/queries';
import { seedDemo } from '@/lib/seed';
import { pushTo } from '@/lib/push';
import { SCORE_KEYS } from '@/lib/utils';

const str = (fd, k) => (fd.get(k) || '').toString().trim();
const num = (fd, k, d = 0) => (Number.isFinite(Number(str(fd, k))) && str(fd, k) !== '' ? Number(str(fd, k)) : d);
const day = (fd, k) => (str(fd, k) ? new Date(str(fd, k) + 'T23:59:59Z') : null);
const list = (s) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
const ok = (msg) => { revalidatePath('/', 'layout'); return { ok: msg }; };
const same = (a, b) => String(a) === String(b);

const safe = (fn) => async (_prev, fd) => {
  try {
    await db();
    return await fn(fd);
  } catch (e) {
    if (e?.digest?.startsWith?.('NEXT_REDIRECT')) throw e;
    return { error: e.message || 'Something went wrong.' };
  }
};

async function me(roles) {
  const u = await getUser();
  if (!u) throw new Error('Your session expired. Sign in again.');
  if (roles && !roles.includes(u.role)) throw new Error('You do not have permission to do that.');
  return u;
}
const log = (u, action, entity, detail) => AuditLog.create({ user: u._id, action, entity, detail });
async function notify(ids, text, href = '/notifications') {
  const users = [...new Set(ids.filter(Boolean).map(String))];
  if (!users.length) return;
  await Notification.insertMany(users.map((user) => ({ user, text, href })));
  await pushTo(users, text, href).catch(() => {}); // phone push; never blocks the action
}
const admins = async () => (await User.find({ role: 'admin', active: true }).select('_id').lean()).map((a) => a._id);

const ALLOWED = /\.(png|jpe?g|gif|webp|pdf|docx?|xlsx?|pptx?|csv|txt|zip)$/i;
async function saveFiles(fd, key, u) {
  const out = [];
  for (const f of fd.getAll(key)) {
    if (!f || typeof f === 'string' || !f.size) continue;
    if (!ALLOWED.test(f.name)) throw new Error(`"${f.name}" is not an allowed file type.`);
    if (f.size > 4 * 1024 * 1024) throw new Error(`"${f.name}" is larger than 4 MB.`);
    const d = await FileDoc.create({ name: f.name, mime: f.type, size: f.size, data: Buffer.from(await f.arrayBuffer()), uploadedBy: u._id });
    out.push({ id: String(d._id), name: f.name });
  }
  return out;
}

async function ownProject(u, id) {
  const p = await Project.findById(id);
  if (!p) throw new Error('Project not found.');
  if (u.role !== 'admin' && !same(p.leader, u._id)) throw new Error('You can only manage projects assigned to you.');
  return p;
}

/* ---------- auth ---------- */
export const login = safe(async (fd) => {
  const id = str(fd, 'email').toLowerCase();
  const u = await User.findOne({ $or: [{ email: id }, { username: id }] });
  if (!u || !u.active || !(await bcrypt.compare(str(fd, 'password'), u.passwordHash))) return { error: 'Wrong email/username or password.' };
  await createSession(u._id);
  await AuditLog.create({ user: u._id, action: 'login', entity: 'User', detail: u.email });
  redirect('/dashboard');
});

export async function logout() {
  const u = await getUser();
  if (u) await AuditLog.create({ user: u._id, action: 'logout', entity: 'User', detail: u.email });
  await destroySession();
  redirect('/login');
}

export const setup = safe(async (fd) => {
  if (await User.countDocuments()) return { error: 'Setup is already done. Sign in instead.' };
  if (str(fd, 'password').length < 8) return { error: 'Use a password with at least 8 characters.' };
  const admin = await User.create({
    name: str(fd, 'name'), email: str(fd, 'email').toLowerCase(), role: 'admin', employeeId: 'EMP-001', designation: 'Administrator',
    department: 'Management', joiningDate: new Date(), passwordHash: await bcrypt.hash(str(fd, 'password'), 10),
  });
  if (fd.get('demo')) await seedDemo(admin);
  await createSession(admin._id);
  redirect('/dashboard');
});

export const changePassword = safe(async (fd) => {
  const u = await me();
  const doc = await User.findById(u._id);
  if (!(await bcrypt.compare(str(fd, 'current'), doc.passwordHash))) return { error: 'Current password is wrong.' };
  if (str(fd, 'next').length < 8) return { error: 'New password needs at least 8 characters.' };
  doc.passwordHash = await bcrypt.hash(str(fd, 'next'), 10);
  await doc.save();
  await log(u, 'password changed', 'User', u.email);
  return ok('Password updated.');
});

/* ---------- employees ---------- */
export const createEmployee = safe(async (fd) => {
  const u = await me(['admin']);
  const email = str(fd, 'email').toLowerCase();
  if (await User.findOne({ email })) return { error: 'An account with this email already exists.' };
  if (str(fd, 'password').length < 8) return { error: 'Password needs at least 8 characters.' };
  const n = await User.countDocuments();
  const e = await User.create({
    name: str(fd, 'name'), email, role: str(fd, 'role') || 'member', employeeId: str(fd, 'employeeId') || `EMP-${String(n + 1).padStart(3, '0')}`,
    designation: str(fd, 'designation'), department: str(fd, 'department'), skills: list(str(fd, 'skills')), capacity: num(fd, 'capacity', 40),
    joiningDate: day(fd, 'joiningDate') || new Date(), passwordHash: await bcrypt.hash(str(fd, 'password'), 10),
  });
  await log(u, 'employee registered', 'User', `${e.name} (${e.role})`);
  return ok(`${e.name} was added.`);
});

export const updateEmployee = safe(async (fd) => {
  const u = await me(['admin']);
  const e = await User.findById(str(fd, 'id'));
  if (!e) return { error: 'Employee not found.' };
  const role = str(fd, 'role');
  if (same(e._id, u._id) && (role !== 'admin' || !fd.get('active'))) return { error: 'You cannot demote or deactivate your own account.' };
  const promoted = role === 'leader' && e.role !== 'leader';
  Object.assign(e, { designation: str(fd, 'designation'), department: str(fd, 'department'), skills: list(str(fd, 'skills')), capacity: num(fd, 'capacity', 40), role, active: !!fd.get('active') });
  await e.save();
  if (promoted) await notify([e._id], 'You were appointed as a project leader and added to the management group.', '/messages');
  await log(u, 'employee updated', 'User', `${e.name}: role ${role}, active ${e.active}`);
  return ok('Saved.');
});

/* ---------- projects ---------- */
export const createProject = safe(async (fd) => {
  const u = await me(['admin']);
  const leader = await User.findOne({ _id: str(fd, 'leader'), role: 'leader' });
  if (!leader) return { error: 'Pick a project leader.' };
  const start = day(fd, 'startDate'), end = day(fd, 'endDate');
  if (!start || !end || end < start) return { error: 'Enter a start date and an end date after it.' };
  const n = await Project.countDocuments();
  const p = await Project.create({
    code: `PRJ-${String(n + 1).padStart(3, '0')}`, title: str(fd, 'title'), description: str(fd, 'description'), objectives: str(fd, 'objectives'),
    startDate: start, originalEndDate: end, endDate: end, leader: leader._id,
    deliverables: str(fd, 'deliverables').split('\n').map((s) => s.trim()).filter(Boolean).map((title) => ({ title })),
  });
  await notify([leader._id], `You are now leading ${p.title}.`, `/projects/${p._id}`);
  await log(u, 'project created', 'Project', `${p.code} ${p.title}`);
  redirect(`/projects/${p._id}`);
});

export const addMember = safe(async (fd) => {
  const u = await me(['leader']);
  const p = await ownProject(u, str(fd, 'project'));
  const e = await User.findOne({ _id: str(fd, 'user'), role: 'member', active: true });
  if (!e) return { error: 'Pick an employee.' };
  if (p.members.some((m) => same(m, e._id))) return { error: 'Already on this project.' };
  p.members.push(e._id);
  await p.save();
  await notify([e._id], `You were added to ${p.title}.`, `/projects/${p._id}`);
  await log(u, 'member added', 'Project', `${e.name} to ${p.code}`);
  return ok(`${e.name} joined the team.`);
});

export const removeMember = safe(async (fd) => {
  const u = await me(['leader']);
  const p = await ownProject(u, str(fd, 'project'));
  const open = await Task.countDocuments({ project: p._id, assignee: str(fd, 'user'), status: { $ne: 'Approved' } });
  if (open) return { error: `This person still has ${open} open task(s). Reassign them first so workload stays balanced.` };
  p.members = p.members.filter((m) => !same(m, str(fd, 'user')));
  await p.save();
  await log(u, 'member removed', 'Project', p.code);
  return ok('Removed.');
});

export const setProjectStatus = safe(async (fd) => {
  const u = await me(['admin', 'leader']);
  const p = await ownProject(u, str(fd, 'project'));
  const s = str(fd, 'status');
  if (!['Not Started', 'In Progress', 'On Hold', 'Delayed'].includes(s)) return { error: 'Projects are closed from the deliverables section.' };
  p.status = s;
  await p.save();
  await log(u, 'project status', 'Project', `${p.code} → ${s}`);
  return ok('Status updated.');
});

/* ---------- tasks ---------- */
export const createTask = safe(async (fd) => {
  const u = await me(['leader']);
  const p = await ownProject(u, str(fd, 'project'));
  const a = await User.findById(str(fd, 'assignee'));
  if (!a || !p.members.some((m) => same(m, a._id))) return { error: 'Choose someone from this project’s team.' };
  const hours = num(fd, 'estimatedHours');
  const total = await loadCheck(a._id, hours);
  if (total > a.capacity && !fd.get('override'))
    return { warning: `Workload warning: ${a.name} would carry ${total}h of open work against a ${a.capacity}h capacity. Tick “Assign anyway” to continue.`, error: null };
  const n = await Task.countDocuments();
  const dl = day(fd, 'deadline');
  const t = await Task.create({
    code: `TSK-${String(n + 1).padStart(3, '0')}`, project: p._id, title: str(fd, 'title'), description: str(fd, 'description'), expectedOutcome: str(fd, 'expectedOutcome'),
    priority: str(fd, 'priority') || 'Medium', startDate: day(fd, 'startDate') || new Date(), deadline: dl, originalDeadline: dl, estimatedHours: hours, assignee: a._id,
    history: [{ by: u._id, text: `Assigned to ${a.name}` }],
  });
  if (p.status === 'Not Started') { p.status = 'In Progress'; await p.save(); }
  await notify([a._id], `New task: ${t.title}`, `/tasks/${t._id}`);
  await log(u, 'task created', 'Task', `${t.code} → ${a.name}`);
  redirect(`/tasks/${t._id}`);
});

export const reassignTask = safe(async (fd) => {
  const u = await me(['leader']);
  const t = await Task.findById(str(fd, 'task'));
  const p = await ownProject(u, t.project);
  const a = await User.findById(str(fd, 'assignee'));
  if (!a || !p.members.some((m) => same(m, a._id))) return { error: 'Choose someone from the project team.' };
  if (!str(fd, 'reason')) return { error: 'Give a reason for the change.' };
  if (t.status === 'Approved') return { error: 'Approved tasks cannot be reassigned.' };
  const total = await loadCheck(a._id, t.estimatedHours, t._id);
  if (total > a.capacity && !fd.get('override')) return { warning: `${a.name} would carry ${total}h against a ${a.capacity}h capacity. Tick “Assign anyway” to continue.` };
  const prev = t.assignee;
  t.assignee = a._id;
  t.history.push({ by: u._id, text: `Reassigned to ${a.name}. Reason: ${str(fd, 'reason')}` });
  await t.save();
  await notify([a._id, prev], `Task “${t.title}” was reassigned.`, `/tasks/${t._id}`);
  await log(u, 'task reassigned', 'Task', `${t.code} → ${a.name}: ${str(fd, 'reason')}`);
  return ok('Task reassigned.');
});

export const updateTask = safe(async (fd) => {
  const u = await me(['leader', 'admin']);
  const t = await Task.findById(str(fd, 'task'));
  if (!t) return { error: 'Task not found.' };
  await ownProject(u, t.project);
  if (t.status === 'Approved') return { error: 'Approved tasks are locked for the record.' };
  const hours = num(fd, 'estimatedHours', t.estimatedHours);
  if (hours !== t.estimatedHours) {
    const a = await User.findById(t.assignee);
    const total = await loadCheck(t.assignee, hours, t._id);
    if (total > a.capacity && !fd.get('override')) return { warning: `${a.name} would carry ${total}h against a ${a.capacity}h capacity. Tick “Save anyway” to continue.` };
  }
  if (!str(fd, 'title')) return { error: 'A task needs a title.' };
  Object.assign(t, { title: str(fd, 'title'), description: str(fd, 'description'), expectedOutcome: str(fd, 'expectedOutcome'), priority: str(fd, 'priority') || t.priority, estimatedHours: hours });
  t.history.push({ by: u._id, text: 'Task details edited' });
  await t.save();
  await notify([t.assignee], `“${t.title}” was updated.`, `/tasks/${t._id}`);
  await log(u, 'task updated', 'Task', t.code);
  return ok('Task updated.');
});

export const deleteTask = safe(async (fd) => {
  const u = await me(['leader', 'admin']);
  const t = await Task.findById(str(fd, 'task'));
  if (!t) return { error: 'Task not found.' };
  await ownProject(u, t.project);
  if (t.status === 'Approved') return { error: 'Approved tasks are kept for the record and cannot be deleted.' };
  await Task.findByIdAndDelete(t._id);
  await Message.deleteMany({ scope: 'task', ref: t._id });
  await notify([t.assignee], `“${t.title}” was removed.`, '/tasks');
  await log(u, 'task deleted', 'Task', `${t.code} ${t.title}`);
  revalidatePath('/', 'layout');
  if (str(fd, 'redirect')) redirect(str(fd, 'redirect'));
  return { ok: 'Task deleted.' };
});

export const updateProgress = safe(async (fd) => {
  const u = await me(['member']);
  const t = await Task.findById(str(fd, 'task'));
  if (!t || !same(t.assignee, u._id)) return { error: 'This task is not assigned to you.' };
  if (['Submitted', 'Approved'].includes(t.status)) return { error: 'This task is already submitted.' };
  t.progress = Math.max(0, Math.min(99, num(fd, 'progress')));
  if (t.progress > 0 && t.status === 'To Do') t.status = 'In Progress';
  await t.save();
  return ok('Progress saved.');
});

export const submitTask = safe(async (fd) => {
  const u = await me(['member']);
  const t = await Task.findById(str(fd, 'task')).populate('project');
  if (!t || !same(t.assignee, u._id)) return { error: 'This task is not assigned to you.' };
  if (!['To Do', 'In Progress', 'Rejected'].includes(t.status)) return { error: 'This task cannot be submitted right now.' };
  const files = await saveFiles(fd, 'files', u);
  if (!files.length && !str(fd, 'note')) return { error: 'Add a note or upload evidence of your work.' };
  t.submissions.push({ version: t.submissions.length + 1, note: str(fd, 'note'), files, submittedAt: new Date() });
  t.status = 'Submitted';
  t.progress = 100;
  await t.save();
  await notify([t.project.leader], `${u.name} submitted “${t.title}” for review.`, `/tasks/${t._id}`);
  await log(u, 'task submitted', 'Task', `${t.code} v${t.submissions.length}`);
  return ok('Submitted for review.');
});

export const reviewTask = safe(async (fd) => {
  const u = await me(['leader']);
  const t = await Task.findById(str(fd, 'task'));
  await ownProject(u, t.project);
  const s = t.submissions[t.submissions.length - 1];
  if (t.status !== 'Submitted' || !s) return { error: 'Nothing to review.' };
  const approve = str(fd, 'decision') === 'approve';
  if (!approve && !str(fd, 'feedback')) return { error: 'Give feedback when rejecting work.' };
  Object.assign(s, { status: approve ? 'Approved' : 'Rejected', feedback: str(fd, 'feedback'), reviewedBy: u._id, reviewedAt: new Date() });
  t.status = approve ? 'Approved' : 'Rejected';
  await t.save();
  await notify([t.assignee], `“${t.title}” was ${approve ? 'approved' : 'rejected'}.`, `/tasks/${t._id}`);
  await log(u, approve ? 'task approved' : 'task rejected', 'Task', `${t.code} v${s.version}`);
  return ok(approve ? 'Approved.' : 'Sent back with feedback.');
});

export const raiseConcern = safe(async (fd) => {
  const u = await me(['member']);
  const t = await Task.findById(str(fd, 'task')).populate('project');
  if (!t || !same(t.assignee, u._id)) return { error: 'This task is not assigned to you.' };
  if (!str(fd, 'text')) return { error: 'Write your concern or question.' };
  t.concerns.push({ by: u._id, text: str(fd, 'text') });
  await t.save();
  await notify([t.project.leader], `${u.name} raised a concern on “${t.title}”.`, `/tasks/${t._id}`);
  return ok('Sent to your project leader.');
});

export const resolveConcern = safe(async (fd) => {
  const u = await me(['leader']);
  const t = await Task.findById(str(fd, 'task'));
  await ownProject(u, t.project);
  t.concerns.id(str(fd, 'concern')).resolved = true;
  await t.save();
  return ok('Marked resolved.');
});

/* ---------- deadline extensions ---------- */
export const requestExtension = safe(async (fd) => {
  const u = await me();
  const kind = str(fd, 'kind');
  const next = day(fd, 'newDate');
  if (!str(fd, 'reason')) return { error: 'A reason is required for every extension request.' };
  if (!next) return { error: 'Pick the new deadline.' };
  if (kind === 'project') {
    const p = await ownProject(u, str(fd, 'id'));
    if (u.role === 'member') return { error: 'Not allowed.' };
    const ext = { previous: p.endDate, next, reason: str(fd, 'reason'), requester: u._id };
    if (u.role === 'admin') Object.assign(ext, { status: 'Approved', decidedBy: u._id, decidedAt: new Date() });
    p.extensions.push(ext);
    if (u.role === 'admin') p.endDate = next;
    await p.save();
    if (u.role !== 'admin') await notify(await admins(), `${u.name} requested a deadline extension for ${p.title}.`, `/projects/${p._id}`);
    await log(u, 'project extension requested', 'Project', `${p.code}: ${str(fd, 'reason')}`);
    return ok('Extension recorded.');
  }
  const t = await Task.findById(str(fd, 'id')).populate('project');
  const involved = u.role === 'admin' || same(t.project.leader, u._id) || same(t.assignee, u._id);
  if (!involved) return { error: 'Not allowed.' };
  const ext = { previous: t.deadline, next, reason: str(fd, 'reason'), requester: u._id };
  if (u.role === 'admin') Object.assign(ext, { status: 'Approved', decidedBy: u._id, decidedAt: new Date() });
  t.extensions.push(ext);
  if (u.role === 'admin') t.deadline = next;
  await t.save();
  if (u.role === 'member') await notify([t.project.leader], `${u.name} asked for more time on “${t.title}”.`, `/tasks/${t._id}`);
  else if (u.role === 'leader') await notify(await admins(), `${u.name} requested a task extension for “${t.title}”.`, `/tasks/${t._id}`);
  await log(u, 'task extension requested', 'Task', `${t.code}: ${str(fd, 'reason')}`);
  return ok('Request sent.');
});

export const decideExtension = safe(async (fd) => {
  const u = await me(['admin', 'leader']);
  const approve = str(fd, 'decision') === 'approve';
  const idx = num(fd, 'index', -1);
  let doc, href;
  if (str(fd, 'kind') === 'project') {
    if (u.role !== 'admin') return { error: 'Only the admin approves project extensions.' };
    doc = await Project.findById(str(fd, 'id')); href = `/projects/${doc._id}`;
  } else {
    doc = await Task.findById(str(fd, 'id')).populate('project'); href = `/tasks/${doc._id}`;
  }
  const ext = doc.extensions[idx];
  if (!ext || ext.status !== 'Pending') return { error: 'This request was already handled.' };
  if (str(fd, 'kind') !== 'project') {
    const requester = await User.findById(ext.requester).select('role').lean();
    const mayDecide = u.role === 'admin' || (requester?.role === 'member' && same(doc.project.leader, u._id));
    if (!mayDecide) return { error: 'This request needs the admin’s approval.' };
  }
  Object.assign(ext, { status: approve ? 'Approved' : 'Rejected', decidedBy: u._id, decidedAt: new Date() });
  if (approve) { if (str(fd, 'kind') === 'project') doc.endDate = ext.next; else doc.deadline = ext.next; }
  await doc.save();
  await notify([ext.requester], `Your extension request was ${approve ? 'approved' : 'rejected'}.`, href);
  await log(u, approve ? 'extension approved' : 'extension rejected', str(fd, 'kind'), `${doc.code}`);
  return ok(approve ? 'Extension approved.' : 'Extension rejected.');
});

/* ---------- project deliverables ---------- */
export const submitDeliverable = safe(async (fd) => {
  const u = await me(['leader']);
  const p = await ownProject(u, str(fd, 'project'));
  const d = p.deliverables.id(str(fd, 'deliverable'));
  if (!d || d.status === 'Approved') return { error: 'This deliverable cannot be submitted.' };
  const files = await saveFiles(fd, 'files', u);
  if (!files.length && !str(fd, 'note')) return { error: 'Add supporting documents or a note.' };
  Object.assign(d, { status: 'Submitted', note: str(fd, 'note'), files, feedback: '' });
  await p.save();
  await notify(await admins(), `${p.title}: “${d.title}” needs approval.`, `/projects/${p._id}`);
  await log(u, 'deliverable submitted', 'Project', `${p.code}: ${d.title}`);
  return ok('Sent to the admin.');
});

export const reviewDeliverable = safe(async (fd) => {
  const u = await me(['admin']);
  const p = await Project.findById(str(fd, 'project'));
  const d = p.deliverables.id(str(fd, 'deliverable'));
  const approve = str(fd, 'decision') === 'approve';
  if (!approve && !str(fd, 'feedback')) return { error: 'Explain why the deliverable is rejected.' };
  d.status = approve ? 'Approved' : 'Rejected';
  d.feedback = str(fd, 'feedback');
  await p.save();
  await notify([p.leader], `“${d.title}” was ${approve ? 'approved' : 'rejected'}.`, `/projects/${p._id}`);
  await log(u, approve ? 'deliverable approved' : 'deliverable rejected', 'Project', `${p.code}: ${d.title}`);
  return ok(approve ? 'Approved.' : 'Rejected with reasons.');
});

export const closeProject = safe(async (fd) => {
  const u = await me(['admin']);
  const p = await Project.findById(str(fd, 'project'));
  const open = p.deliverables.filter((d) => d.mandatory && d.status !== 'Approved');
  if (open.length) return { error: `${open.length} mandatory deliverable(s) are not approved yet.` };
  p.status = 'Completed';
  await p.save();
  await notify([p.leader, ...p.members], `${p.title} is now closed.`, `/projects/${p._id}`);
  await log(u, 'project closed', 'Project', p.code);
  return ok('Project closed.');
});

/* ---------- messaging ---------- */
export const sendMessage = safe(async (fd) => {
  const u = await me();
  const scope = str(fd, 'scope'), ref = str(fd, 'ref') || undefined;
  let to = [];
  if (scope === 'management') {
    if (u.role === 'member') return { error: 'Not allowed.' };
    to = (await User.find({ role: { $in: ['admin', 'leader'] }, active: true }).select('_id').lean()).map((x) => x._id);
  } else if (scope === 'project') {
    const p = await Project.findById(ref);
    if (!(u.role === 'admin' || same(p.leader, u._id) || p.members.some((m) => same(m, u._id)))) return { error: 'Not allowed.' };
    to = [p.leader, ...p.members];
  } else {
    const t = await Task.findById(ref).populate('project');
    if (!(u.role === 'admin' || same(t.project.leader, u._id) || same(t.assignee, u._id))) return { error: 'Not allowed.' };
    to = [t.project.leader, t.assignee];
  }
  const files = await saveFiles(fd, 'file', u);
  if (!str(fd, 'text') && !files.length) return { error: 'Write a message first.' };
  await Message.create({ scope, ref, sender: u._id, text: str(fd, 'text'), files });
  await notify(to.filter((x) => !same(x, u._id)), `${u.name}: ${str(fd, 'text').slice(0, 60) || 'sent a file'}`, scope === 'management' ? '/messages' : scope === 'project' ? `/projects/${ref}` : `/tasks/${ref}`);
  return ok('');
});

/* ---------- performance ---------- */
export const createAppraisal = safe(async (fd) => {
  const u = await me(['leader']);
  const e = await User.findById(str(fd, 'employee'));
  const led = await Project.find({ leader: u._id }).select('_id members').lean();
  if (!e || !led.some((p) => p.members.some((m) => same(m, e._id)))) return { error: 'You can only evaluate people on your projects.' };
  const approved = await Task.countDocuments({ assignee: e._id, status: 'Approved', project: { $in: led.map((p) => p._id) } });
  if (!approved) return { error: 'Evaluations must rest on documented work. This person has no approved tasks on your projects yet.' };
  if (!str(fd, 'feedback')) return { error: 'Add written feedback.' };
  const scores = {};
  SCORE_KEYS.forEach(([k]) => (scores[k] = Math.max(1, Math.min(5, num(fd, k, 3)))));
  await Appraisal.create({ employee: e._id, reviewer: u._id, period: str(fd, 'period'), scores, feedback: str(fd, 'feedback') });
  await notify(await admins(), `${u.name} submitted an appraisal for ${e.name}.`, '/performance');
  await log(u, 'appraisal created', 'Appraisal', e.name);
  return ok('Sent to the admin for review.');
});

export const finalizeAppraisal = safe(async (fd) => {
  const u = await me(['admin']);
  const a = await Appraisal.findById(str(fd, 'id'));
  Object.assign(a, { status: 'Finalized', adminNote: str(fd, 'note') });
  await a.save();
  await notify([a.employee], 'You have a new performance appraisal.', '/performance');
  await log(u, 'appraisal finalized', 'Appraisal', String(a._id));
  return ok('Finalized.');
});

export const respondAppraisal = safe(async (fd) => {
  const u = await me(['member']);
  const a = await Appraisal.findById(str(fd, 'id'));
  if (!a || !same(a.employee, u._id)) return { error: 'Not allowed.' };
  if (!str(fd, 'text')) return { error: 'Write your response.' };
  Object.assign(a, { response: str(fd, 'text'), appealStatus: 'Open' });
  await a.save();
  await notify(await admins(), `${u.name} responded to an appraisal.`, '/performance');
  return ok('Response sent.');
});

export const resolveAppeal = safe(async (fd) => {
  const u = await me(['admin']);
  const a = await Appraisal.findById(str(fd, 'id'));
  Object.assign(a, { appealStatus: 'Resolved', appealDecision: str(fd, 'decision') });
  await a.save();
  await notify([a.employee], 'Your appraisal response was reviewed.', '/performance');
  await log(u, 'appeal resolved', 'Appraisal', String(a._id));
  return ok('Appeal resolved.');
});

export const savePromotion = safe(async (fd) => {
  const u = await me(['admin']);
  const position = str(fd, 'position');
  if (!position) return { error: 'Enter the position name.' };
  await PromotionCriteria.findOneAndUpdate({ position }, { position, minMonths: num(fd, 'minMonths'), minScore: num(fd, 'minScore'), skills: list(str(fd, 'skills')), achievements: list(str(fd, 'achievements')) }, { upsert: true });
  await log(u, 'promotion criteria saved', 'PromotionCriteria', position);
  return ok('Criteria saved.');
});

export const deletePromotion = safe(async (fd) => {
  const u = await me(['admin']);
  await PromotionCriteria.findByIdAndDelete(str(fd, 'id'));
  await log(u, 'promotion criteria removed', 'PromotionCriteria', str(fd, 'id'));
  return ok('Removed.');
});

// Promotions are always a manual decision (FR-86)
export const promote = safe(async (fd) => {
  const u = await me(['admin']);
  const e = await User.findById(str(fd, 'user'));
  const position = str(fd, 'position');
  e.promotions.push({ position, date: new Date(), by: u._id });
  e.designation = position;
  await e.save();
  await notify([e._id], `You were promoted to ${position}.`, '/performance');
  await log(u, 'employee promoted', 'User', `${e.name} → ${position}`);
  return ok(`${e.name} is now ${position}.`);
});

export const markAllRead = safe(async () => {
  const u = await me();
  await Notification.updateMany({ user: u._id, read: false }, { read: true });
  return ok('');
});
