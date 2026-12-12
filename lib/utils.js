export const cn = (...a) => a.filter(Boolean).join(' ');
export const ser = (x) => JSON.parse(JSON.stringify(x));
export const fmt = (d, o) => (d ? new Date(d).toLocaleDateString('en-GB', o || { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');
export const fmtTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
export const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const initials = (n) => (n || '?').split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export const SCORE_KEYS = [
  ['quality', 'Work quality'], ['completion', 'Task completion'], ['timeliness', 'Timeliness'],
  ['responsibility', 'Responsibility'], ['teamwork', 'Teamwork'], ['problemSolving', 'Problem solving'],
];
export const avgScore = (s) => {
  const v = SCORE_KEYS.map(([k]) => Number(s?.[k]) || 0);
  return v.reduce((a, b) => a + b, 0) / v.length;
};

// Overdue vs approved extension vs completed (FR-59, FR-60)
export function deadlineState(item) {
  if (item.status === 'Approved' || item.status === 'Completed') return { label: 'Completed', tone: 'green' };
  const dl = new Date(item.deadline || item.endDate);
  if (dl < new Date()) return { label: 'Overdue', tone: 'red' };
  if ((item.extensions || []).some((e) => e.status === 'Approved')) return { label: 'Extended', tone: 'purple' };
  return { label: 'On track', tone: 'gray' };
}

export const statusTone = (s) =>
  ({ Approved: 'green', Completed: 'green', 'In Progress': 'purple', Submitted: 'dark', Rejected: 'red', Delayed: 'red', 'On Hold': 'gray', 'To Do': 'gray', 'Not Started': 'gray', Pending: 'gray', Finalized: 'green' }[s] || 'gray');
