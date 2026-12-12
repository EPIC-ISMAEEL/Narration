import bcrypt from 'bcryptjs';
import { User, Project, Task, Appraisal, PromotionCriteria } from './models';

const day = 86400000;
const ago = (n) => new Date(Date.now() - n * day);
const ahead = (n) => new Date(Date.now() + n * day);

export async function seedDemo(admin) {
  const passwordHash = await bcrypt.hash('Narration@123', 10);
  const mk = (o) => User.create({ passwordHash, joiningDate: ago(400), ...o });
  const sara = await mk({ name: 'Sara Khan', email: 'sara@narration.demo', role: 'leader', employeeId: 'EMP-002', designation: 'Engineering Manager', department: 'Engineering', skills: ['React', 'Node.js', 'MongoDB'], capacity: 40 });
  const ali = await mk({ name: 'Ali Raza', email: 'ali@narration.demo', employeeId: 'EMP-003', designation: 'Frontend Developer', department: 'Engineering', skills: ['React', 'Tailwind', 'Next.js'], capacity: 40, joiningDate: ago(620) });
  const hina = await mk({ name: 'Hina Malik', email: 'hina@narration.demo', employeeId: 'EMP-004', designation: 'Backend Developer', department: 'Engineering', skills: ['Node.js', 'MongoDB', 'Docker'], capacity: 40, joiningDate: ago(300) });
  const usman = await mk({ name: 'Usman Tariq', email: 'usman@narration.demo', employeeId: 'EMP-005', designation: 'QA Engineer', department: 'Quality', skills: ['Testing', 'Cypress'], capacity: 30, joiningDate: ago(240) });

  const p = await Project.create({
    code: 'PRJ-001', title: 'Customer Portal Revamp', description: 'Rebuild the customer portal with a faster, simpler experience.',
    objectives: 'Cut support tickets by 30% and improve onboarding completion.', startDate: ago(21), originalEndDate: ahead(24), endDate: ahead(24),
    status: 'In Progress', leader: sara._id, members: [ali._id, hina._id, usman._id],
    deliverables: [
      { title: 'Design system', mandatory: true, status: 'Approved' },
      { title: 'Authentication and onboarding', mandatory: true, status: 'Pending' },
      { title: 'Reporting module', mandatory: true, status: 'Pending' },
      { title: 'User documentation', mandatory: false, status: 'Pending' },
    ],
  });

  const sub = (v, status, d, note, feedback) => ({ version: v, note, files: [], submittedAt: ago(d + 1), status, feedback, reviewedBy: status === 'Pending' ? undefined : sara._id, reviewedAt: status === 'Pending' ? undefined : ago(d) });
  const T = (n, o) => Task.create({ code: `TSK-00${n}`, project: p._id, priority: 'Medium', startDate: ago(18), expectedOutcome: 'Meets the acceptance notes and passes review.', ...o, originalDeadline: o.deadline });
  await T(1, { title: 'Create colour and type tokens', assignee: ali._id, estimatedHours: 10, deadline: ago(12), status: 'Approved', progress: 100, submissions: [sub(1, 'Approved', 13, 'Tokens published in the repo.')] });
  await T(2, { title: 'Component library: buttons and forms', assignee: ali._id, estimatedHours: 14, deadline: ago(6), status: 'Approved', progress: 100, priority: 'High', submissions: [sub(1, 'Rejected', 9, 'First pass.', 'Focus states are missing.'), sub(2, 'Approved', 5, 'Added focus states.')] });
  await T(3, { title: 'Login and session API', assignee: hina._id, estimatedHours: 16, deadline: ago(3), status: 'Approved', progress: 100, priority: 'High', submissions: [sub(1, 'Approved', 3, 'Endpoints and tests are in.')] });
  await T(4, { title: 'Onboarding flow screens', assignee: ali._id, estimatedHours: 18, deadline: ahead(5), status: 'In Progress', progress: 55 });
  await T(5, { title: 'Reporting queries and caching', assignee: hina._id, estimatedHours: 22, deadline: ahead(9), status: 'Submitted', progress: 100, priority: 'High', submissions: [sub(1, 'Pending', 0, 'Ready for review.')] });
  await T(6, { title: 'Regression test plan', assignee: usman._id, estimatedHours: 12, deadline: ago(2), status: 'In Progress', progress: 30 });
  await T(7, { title: 'Accessibility audit', assignee: usman._id, estimatedHours: 8, deadline: ahead(12), status: 'To Do', progress: 0, priority: 'Low' });

  await Appraisal.create({ employee: ali._id, reviewer: sara._id, period: 'Q3', scores: { quality: 5, completion: 4, timeliness: 4, responsibility: 5, teamwork: 4, problemSolving: 5 }, feedback: 'Consistently clean work. Pick up more review duties next quarter.', status: 'Finalized' });
  await PromotionCriteria.create({ position: 'Senior Developer', minMonths: 18, minScore: 4, skills: ['React', 'Node.js'], achievements: ['Lead one project delivery', 'Mentor a junior colleague'] });
  await PromotionCriteria.create({ position: 'Team Lead', minMonths: 30, minScore: 4.2, skills: ['Node.js', 'MongoDB'], achievements: ['Run two project retrospectives'] });
}
