import mongoose from 'mongoose';
const { Schema, models, model } = mongoose;
const Id = Schema.Types.ObjectId;
const def = (name, schema) => models[name] || model(name, new Schema(schema, { timestamps: true }));

const FileRef = { id: String, name: String };
const Extension = { previous: Date, next: Date, reason: String, requester: { type: Id, ref: 'User' }, status: { type: String, default: 'Pending' }, decidedBy: { type: Id, ref: 'User' }, decidedAt: Date, requestedAt: { type: Date, default: Date.now } };

export const User = def('User', {
  name: String,
  email: { type: String, unique: true, lowercase: true },
  username: { type: String, unique: true, sparse: true, lowercase: true },
  passwordHash: String,
  role: { type: String, enum: ['admin', 'leader', 'member'], default: 'member' },
  employeeId: String,
  designation: String,
  department: String,
  skills: [String],
  joiningDate: Date,
  capacity: { type: Number, default: 40 }, // hours of open work an employee can carry
  active: { type: Boolean, default: true },
  fcmTokens: [String], // phone push tokens (one per signed-in device)
  promotions: [{ position: String, date: Date, by: { type: Id, ref: 'User' } }],
});

export const Project = def('Project', {
  code: String,
  title: String,
  description: String,
  objectives: String,
  startDate: Date,
  originalEndDate: Date,
  endDate: Date,
  status: { type: String, default: 'Not Started' },
  leader: { type: Id, ref: 'User' },
  members: [{ type: Id, ref: 'User' }],
  deliverables: [{ title: String, mandatory: { type: Boolean, default: true }, status: { type: String, default: 'Pending' }, note: String, files: [FileRef], feedback: String }],
  extensions: [Extension],
});

export const Task = def('Task', {
  code: String,
  project: { type: Id, ref: 'Project' },
  title: String,
  description: String,
  expectedOutcome: String,
  priority: { type: String, default: 'Medium' },
  startDate: Date,
  originalDeadline: Date,
  deadline: Date,
  estimatedHours: { type: Number, default: 0 },
  assignee: { type: Id, ref: 'User' },
  status: { type: String, default: 'To Do' },
  progress: { type: Number, default: 0 },
  submissions: [{ version: Number, note: String, files: [FileRef], submittedAt: Date, status: { type: String, default: 'Pending' }, feedback: String, reviewedBy: { type: Id, ref: 'User' }, reviewedAt: Date }],
  extensions: [Extension],
  history: [{ at: { type: Date, default: Date.now }, by: { type: Id, ref: 'User' }, text: String }],
  concerns: [{ by: { type: Id, ref: 'User' }, text: String, at: { type: Date, default: Date.now }, resolved: { type: Boolean, default: false } }],
});

export const Message = def('Message', {
  scope: String, // management | project | task
  ref: { type: Id },
  sender: { type: Id, ref: 'User' },
  text: String,
  files: [FileRef],
});

export const Appraisal = def('Appraisal', {
  employee: { type: Id, ref: 'User' },
  reviewer: { type: Id, ref: 'User' },
  period: String,
  scores: { quality: Number, completion: Number, timeliness: Number, responsibility: Number, teamwork: Number, problemSolving: Number },
  feedback: String,
  status: { type: String, default: 'Pending Admin Review' },
  adminNote: String,
  response: String,
  appealStatus: String, // Open | Resolved
  appealDecision: String,
});

export const PromotionCriteria = def('PromotionCriteria', {
  position: String,
  minMonths: Number,
  minScore: Number,
  skills: [String],
  achievements: [String],
});

export const Notification = def('Notification', { user: { type: Id, ref: 'User' }, text: String, href: String, read: { type: Boolean, default: false } });
export const AuditLog = def('AuditLog', { user: { type: Id, ref: 'User' }, action: String, entity: String, detail: String });
export const FileDoc = def('FileDoc', { name: String, mime: String, size: Number, data: Buffer, uploadedBy: { type: Id, ref: 'User' } });

// One row per signed-in phone, used for push notifications
export const Device = def('Device', { user: { type: Id, ref: 'User', index: true }, token: { type: String, unique: true } });
