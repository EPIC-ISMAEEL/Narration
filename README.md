# Narration

Employee Work & Performance Management System built from the SRS: Next.js 15 (App Router), MongoDB (Mongoose), Tailwind CSS.

## Run it

```bash
npm install
cp .env.example .env.local     # then paste your MongoDB connection string into MONGODB_URI
npm run dev
```

Open http://localhost:3000. On a fresh database you are sent to **/setup** to create the first admin (tick "load demo data" to get a leader, three team members, a project, tasks and an appraisal; demo password `Narration@123`, e.g. `sara@narration.demo`).

Set `AUTH_SECRET` to a long random string before deploying. Deploys fine on Vercel (uploaded evidence is stored in MongoDB, 4 MB per file).

## Roles

| Role | Can do |
| --- | --- |
| Admin | Register employees, create projects and assign leaders, approve deliverables and extensions, close projects, finalize appraisals, define promotion criteria, promote people, read the audit log |
| Project leader | Manage own projects and teams, create/assign/reassign tasks (with workload warnings), review submissions, submit deliverables, request extensions, write appraisals |
| Team member | See assigned tasks, update progress, submit evidence, raise concerns, request more time, view appraisals, respond/appeal, track promotion requirements |

## Where things live

- `app/actions.js` all server actions and permission checks
- `lib/models.js` Mongoose models (User, Project, Task, Message, Appraisal, PromotionCriteria, Notification, AuditLog, FileDoc)
- `components/widgets.jsx` the dashboard widget library (stat tiles, gauges, bar/line cards, timeline, calendar, to-do, status, upload, labels…)
- `tailwind.config.js` theme colours (`ink`, `mint`, `lilac`, `mist`, `paper`)

## SRS coverage notes

- "Capacity" is the number of estimated hours of open work an employee can carry. Assigning beyond it shows a warning and needs "Assign anyway".
- Not in v1 (listed as future enhancements in the SRS): AI scheduling, payroll, leave, mobile apps, GitHub/Jira integration. Notifications are in-app only (no email service wired up yet).
