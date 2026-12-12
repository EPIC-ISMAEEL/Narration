import { avgScore } from './utils';

// Compare an employee with a promotion criteria set. Never promotes automatically (FR-86).
export function promotionProgress(user, appraisals, c) {
  const finals = appraisals.filter((a) => a.status === 'Finalized');
  const avg = finals.length ? finals.reduce((s, a) => s + avgScore(a.scores), 0) / finals.length : 0;
  const months = Math.floor((Date.now() - new Date(user.joiningDate || Date.now())) / (30.4 * 86400000));
  const have = (user.skills || []).map((s) => s.toLowerCase());
  const missing = (c.skills || []).filter((s) => !have.includes(s.toLowerCase()));
  const checks = [
    { label: `Experience ${months}/${c.minMonths} months`, ok: months >= (c.minMonths || 0) },
    { label: `Average score ${avg ? avg.toFixed(1) : '–'}/${c.minScore || 0}`, ok: avg >= (c.minScore || 0) && finals.length > 0 },
    { label: missing.length ? `Missing skills: ${missing.join(', ')}` : 'Required skills covered', ok: !missing.length },
  ];
  return { avg, months, checks, eligible: checks.every((x) => x.ok), done: checks.filter((x) => x.ok).length, total: checks.length };
}
