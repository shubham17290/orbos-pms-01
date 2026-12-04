# Orb OS — Project 01: Personal Management System

> Master Product Requirements & Development Specification.
> Source: product owner (provided 2026-12-04). Canonical requirements reference
> for this repository. Phase docs in `docs/development-reports/` and the
> reconciled plan in `docs/implementation-plan.md` must stay consistent with
> this document.

**Parent Ecosystem:** Orb OS — Unified Life Operating System
**Project:** Project 01 — Personal Management System
**Product Type:** AI-Powered Personal Life Management Application
**Development Approach:** Modular, Frontend-First, Phase-by-Phase
**Architecture:** Modular Monolith initially, Integration-Ready for Orb OS
**Primary Objective:** Help individuals organize, plan, execute, monitor, and improve their personal lives through one intelligent digital environment.

## 1. Project Vision

Build a comprehensive Personal Management System that acts as a centralized digital control centre for an individual's personal life.

The application should help users:

- Organize their daily activities.
- Manage personal responsibilities.
- Create and achieve goals.
- Plan daily, weekly, and monthly schedules.
- Manage tasks and priorities.
- Maintain habits and routines.
- Organize personal notes.
- Track their productivity.
- Monitor personal progress.
- Receive intelligent AI assistance.
- Make better personal decisions.

The application must go beyond being an ordinary To-Do application.

It should connect goals, milestones, tasks, schedules, habits, activities, and personal progress into one integrated system.

**Core Product Philosophy:** Personal Organization → Planning → Execution → Tracking → Analysis → Improvement.

## 2. Target Users

1. Students.
2. Working professionals.
3. Software engineers.
4. Entrepreneurs.
5. Freelancers.
6. Individuals managing personal responsibilities.
7. People interested in productivity and self-improvement.

Each user should be able to personalize the application according to their individual requirements.

## 3. Complete Application Structure

### Module 01 — Personal Dashboard

Purpose: Provide a centralized overview of the user's personal life.

Features: personalized welcome section; current date/time; today's overview; daily task summary; pending/completed/overdue tasks; upcoming deadlines; active goals overview; goal progress indicators; daily schedule; calendar overview; habit completion summary; productivity statistics; recent activities; important notifications; quick actions; AI-generated daily insights.

Widgets: Today's Focus · Priority Tasks · Upcoming Events · Active Goals · Goal Progress · Daily Habits · Productivity Overview · Recent Activities · AI Recommendations.

Requirements: customizable widget arrangement; responsive layout; useful empty states; loading and error states; real-time updates where supported; user-specific information only.

### Module 02 — Goals Management

Purpose: Help users define, organize, and achieve their personal ambitions.

Features: create/edit/delete/archive goals; categorization; short-term and long-term goals; descriptions; start/target dates; priority; status management; progress tracking; completion history; goal review; goal reminders.

Goal Categories: Education, Career, Personal Development, Financial, Health, Fitness, Family, Technical Skills, Research, Other.

Goal Status: Not Started, In Progress, On Hold, Completed, Cancelled.

Each goal contains: Goal ID, Title, Description, Category, Priority, Start Date, Target Date, Status, Progress, Associated Milestones, Associated Tasks, Created At, Updated At.

### Module 03 — Milestone Management

Purpose: Convert large goals into smaller, measurable achievements.

Features: create/edit/delete milestones; assign to goals; descriptions; deadlines; priorities; completion tracking; associate tasks with milestones; milestone timelines.

Example — Goal: "Become a Computer Scientist at DRDO." Milestones: fundamentals; GATE preparation; advanced programming; research projects; recruitment preparation.

A goal contains multiple milestones; a milestone may contain multiple tasks. Goal progress must be calculated from completed milestones or another clearly defined method — no arbitrary percentages.

### Module 04 — Task Management

Purpose: Complete personal task management environment.

Features: CRUD; complete/reopen; priorities; categories; start date; due date; due time; descriptions; status; recurring tasks; subtasks; reminders; goal association; milestone association; search; filtering; sorting; bulk actions; task history.

Views: All Tasks · My Day · Upcoming · Overdue · Completed · High Priority · By Goal · By Category.

Priority Levels: Critical, High, Medium, Low.
Task Status: Todo, In Progress, Completed, Cancelled.

### Module 05 — Life Planner

Purpose: Organize activities across time periods.

Features: daily/weekly/monthly planners; personal schedule; task scheduling; time blocking; daily priorities; important activities; upcoming deadlines; schedule conflict detection; plan review; rescheduling.

The planner must distinguish between scheduled time and task deadlines.

### Module 06 — Calendar Management

Purpose: Visual representation of personal activities and events.

Features: monthly/weekly/daily calendar; event CRUD; descriptions; start/end time; all-day events; categories; reminders; task deadline visibility; milestone visibility; date navigation; filtering.

Calendar may eventually support external integrations. Do not assume external calendar sync exists until implemented and tested.

### Module 07 — Habit & Routine Management

Purpose: Build consistent habits and maintain healthy routines.

Features: habit CRUD; daily/weekly/custom frequency; completion tracking; history; streaks; statistics; reminders; routine management.

Habit tracking must preserve historical completion records. Streaks must be computed correctly for custom frequencies.

### Module 08 — Personal Notes & Knowledge

Purpose: Personal information and note management.

Features: note CRUD; archive; search; categorize; pin; tags; rich-text or Markdown; associate notes with goals/tasks/events; recently edited.

Autosave only when reliable save confirmation and conflict handling exist.

### Module 09 — Activity History

Chronological record of important user activities: task completion history, goal creation/completion, milestone updates, habit completions, schedule changes, achievements, recent modifications, filtering, date-based history.

### Module 10 — Productivity Analytics & Insights

Daily/weekly/monthly productivity overviews; planned vs completed; completion rate; overdue analysis; goal progress; habit consistency; time allocation where data exists; trends; achievement summaries; historical comparisons.

Analytics must use actual recorded information. Never generate fake productivity scores. Every metric needs a clearly defined calculation.

### Module 11 — Personal AI Assistant

The intelligence layer. Core capabilities: natural language interaction; task/goal creation assistance; goal breakdown; milestone suggestions; daily/weekly planning recommendations; schedule analysis; productivity summaries; goal progress analysis; prioritization suggestions; context-aware assistance; personal knowledge retrieval; action confirmation; conversation history.

**AI Safety Requirements:** AI must only access authorized user information; must not invent personal history; must not silently modify important data; important actions require user confirmation; AI recommendations must be distinguishable from actual records; tool execution must be permission-controlled; conversations must not expose another user's information. AI is initially an assistant, not an unrestricted autonomous agent.

## 4. Application Navigation

Sidebar primary navigation: Overview · My Goals · Milestones · Planner · Tasks · Calendar · Habits & Routines · Notes · Activity History · Insights · AI Assistant · Settings.

Additional: top bar, global search, notification centre, profile menu, quick-create menu, breadcrumbs, responsive mobile navigation. Keep navigation simple; do not display every feature on the dashboard.

## 5. Complete User Workflow

1. Register / sign in.
2. Initial profile setup.
3. Enter dashboard.
4. Create a personal goal.
5. Define milestones.
6. Create tasks tied to milestones.
7. Schedule tasks in the planner.
8. Review via dashboard.
9. Complete tasks, record habits.
10. System updates goal/milestone progress.
11. Activity history records changes.
12. Analytics generates insights from actual records.
13. AI assistant reviews authorized information and recommends.
14. User reviews and approves suggested changes.
15. User continues improving plans.

All modules must share consistent information (completing a task updates status, activity history, milestone progress, and dashboard without duplicate entry).

## 6. UI/UX Design Requirements

Direction: modern, minimal, premium, professional, responsive, clean, productivity-focused, accessible.

Suggested palette: Primary background `#050807`; secondary background `#0B1210`; primary accent `#34D399`; secondary accent `#A7F3D0`; primary text `#F2F7F4`; secondary text `#9DB0AA`; highlight `#D6B25E`.

Principles: consistent spacing; clear hierarchy; reusable components; accessible typography; responsive layouts; meaningful animations only; consistent buttons/forms; useful empty states; clear success/error feedback; confirmation before destructive actions; loading skeletons.

Required shared components: sidebar, header, dashboard/metric/task/goal cards, progress indicators, calendar components, data tables, search input, filter controls, dialogs, drawers, dropdowns, forms, notifications, empty states, confirmation dialogs.

All screens use shared design tokens and reusable components.

## 7. Technical Architecture

Modular monolith first; no premature microservices.

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, shadcn/ui.
- **Backend:** Node.js, NestJS, REST APIs, modular domain organization.
- **Database:** PostgreSQL, Prisma ORM.
- **Authentication:** integration-ready central Orb OS identity service; secure sessions; user-specific authorization.
- **AI:** LLM API integration; AI orchestration layer; controlled tool calling; context retrieval.
- **Testing:** Vitest or Jest; Playwright; API integration tests.
- **Infrastructure:** Git, GitHub, Docker, environment configuration, cloud deployment.

Initial development prioritizes the frontend with realistic mock data; backend/persistence introduced after core UI and workflows are validated. Do not create fake backend functionality or pretend mock data is permanently saved.

## 8. Proposed Project Directory Structure

```
personal-management/
├── frontend/
│   ├── app/ (auth)/ (workspace)/{dashboard,goals,milestones,planner,tasks,
│   │   calendar,habits,notes,activity,insights,assistant,settings}/
│   ├── components/{layout,dashboard,goals,milestones,tasks,planner,calendar,
│   │   habits,notes,analytics,assistant,shared}/
│   ├── hooks/ lib/ services/ types/ mocks/ styles/
├── backend/
│   ├── src/modules/{users,goals,milestones,tasks,planner,calendar,habits,
│   │   notes,activity,analytics,assistant}/
│   ├── src/{common,database,integrations}/ main.ts
│   └── test/
├── database/{schema,migrations,seeds}/
├── docs/{requirements,architecture,database,api-contracts,ui-ux,development-reports}/
├── tests/ infrastructure/
├── .env.example .gitignore README.md
```

This structure is a proposed starting point and can be refined after repository inspection.

## 9. Database Design

Entities: User, UserProfile, UserPreferences, Goal, GoalCategory, Milestone, Task, Subtask, TaskCategory, CalendarEvent, Habit, HabitLog, Note, NoteTag, ActivityLog, Notification, AIConversation, AIMessage.

Relationships: user→goals→milestones→tasks; user→calendar events; user→habits→completion records; user→notes; user→activity records; user→AI conversations→messages.

Requirements: ownership on every record; stable unique IDs; foreign keys; indexes; validated relationships; consistent timestamps; deletion/archival policies; no duplicate data; migration history; authorization checks. Store UTC, display in the user's configured timezone. Prisma schema must be designed and reviewed before implementation.

## 10. Backend Module Responsibilities

Each module owns its business logic: Users (profile/preferences), Goals (CRUD, status, categorization, progress), Milestones (CRUD, associations, completion), Tasks (CRUD, priorities, recurrence, subtasks, filtering), Planner (daily/weekly/monthly, time blocks, conflict checks), Calendar (event CRUD, date retrieval), Habits (CRUD, frequencies, records, streaks), Notes (CRUD, tags, search, archive), Activity (records, tracking, retrieval), Analytics (metrics, statistics, comparisons), Assistant (conversations, context retrieval, tool permissions, confirmation, execution logs).

## 11. API Design

Versioned REST: `/api/v1/auth`, `/api/v1/profile`, `/api/v1/preferences`, `/api/v1/goals[/:id]`, `/api/v1/milestones[/:id]`, `/api/v1/tasks[/:id]`, `/api/v1/tasks/:id/complete`, `/api/v1/planner/{day,week,month}`, `/api/v1/events[/:id]`, `/api/v1/habits[/:id/logs]`, `/api/v1/notes[/:id]`, `/api/v1/activity`, `/api/v1/analytics/{overview,productivity}`, `/api/v1/assistant/{conversations,messages,actions}`.

Every endpoint: validation, authorization, error handling, response contracts.

## 12. Authentication, Security & Privacy

Secure authentication; authorization on every protected resource; data ownership; input validation; secure password handling; protected endpoints; secure sessions; rate limiting; CSRF where applicable; XSS prevention; secure env vars; audit logging; data retention; backups; privacy-aware AI context. Never expose secret keys client-side; never trust client-supplied user IDs; users access only their own records.

## 13. AI Assistant Architecture

Controlled tool layer: `get_user_profile`, `get_user_tasks`, `get_active_goals`, `get_goal_details`, `get_calendar_events`, `get_habit_summary`, `get_productivity_summary`, `suggest_daily_plan`, `create_task`, `create_goal`, `create_milestone`, `update_task`, `create_calendar_event`.

Workflow: receive request → understand intent → identify required info → retrieve authorized context → propose action → validate arguments → request approval where required → execute authorized action → verify result → report actual outcome.

Distinguish recommendations from executed operations. Initially implement the assistant as a separate integration layer, not coupled directly to database operations.

## 14. Development Roadmap

Phases (do not attempt the whole application in one step):

- **Phase 00 — Discovery & Planning:** repo audit; requirements; architecture; risks; roadmap. Deliverables: audit, requirements doc, architecture doc, implementation plan.
- **Phase 01 — Foundation:** structure, Next.js/TS/Tailwind config, shared UI, design tokens, routing, responsive layout, navigation.
- **Phase 02 — Personal Dashboard:** overview, widgets, quick actions, mock-data-identified.
- **Phase 03 — Goals & Milestones:** full goal/milestone experience, progress visualization.
- **Phase 04 — Task Management:** full task experience.
- **Phase 05 — Planner & Calendar:** planners, time blocks, events, conflict detection.
- **Phase 06 — Habits & Routines:** frequencies, tracking, streaks, analytics.
- **Phase 07 — Notes & Activity History:** notes module, activity history, achievements.
- **Phase 08 — Productivity Analytics:** overviews, statistics, reports, comparisons.
- **Phase 09 — Backend & Database:** NestJS, PostgreSQL, Prisma, auth integration, module APIs, persistence.
- **Phase 10 — Personal AI Assistant:** AI integration, conversations, context retrieval, controlled tool calling, approval, verification.
- **Phase 11 — System Integration & Testing:** E2E, API, DB, authorization, responsive, error handling, performance, security review, data integrity.
- **Phase 12 — Deployment & Release:** production config, backups, deployment, monitoring, error tracking, docs, beta.

One phase at a time; verify before moving on. Every phase includes a verification report.

## 15. Testing Requirements

- **Unit:** goal progress; task status transitions; habit streaks; recurrence rules; date/timezone; analytics calculations.
- **Integration:** goal↔milestone↔task relationships; dashboard aggregation; calendar/planner; auth/authz; DB operations.
- **E2E:** registration/login; goal/milestone/task creation; completion; planner; habits; notes; AI-assisted operations.
- **Security:** unauthorized access; cross-user access; invalid input; sessions; API protection.

## 16. Development Rules for AI Coding Agents

1. Read-only repo audit before changes.
2. Never overwrite working functionality without justification.
3. Never delete files without justification.
4. No unnecessary dependencies.
5. Follow existing architecture where appropriate.
6. One phase at a time.
7. Break phases into small tasks.
8. Verify before the next phase.
9. Consistent UI and design tokens.
10. Proper TypeScript; avoid unnecessary `any`.
11. Reusable components.
12. Separate business logic from presentation.
13. Avoid duplicated logic.
14. Proper error handling.
15. No fabricated backend integrations.
16. Clearly distinguish mock from persistent data.
17. No fake AI functionality.
18. Maintain documentation.
19. Run tests after changes.
20. Run type checking.
21. Run linting.
22. Production builds at milestones.
23. Review diffs before committing.
24. Small, meaningful commits.
25. Never overwrite user data.
26. Never expose secrets.
27. Report blockers honestly.

Phase completion reports include: phase number/title; initial repo state; files created/modified/deleted; features; dependencies added; commands executed; TypeScript/lint/test/build results; known issues; security observations; git commit ID; PASS/FAIL/BLOCKED verdict; recommended next phase. Never claim PASS with failed or unverified steps.

## 17. Definition of Done

All approved modules implemented; primary workflows work; data persists; users access only authorized records; dashboard reflects actual records; goal/milestone progress accurate; tasks/schedules behave correctly; habit history reliable; analytics use real data; AI follows permission rules; responsive layouts work; critical tests pass; production build succeeds; documentation complete; deployment and backup verified.

## 18. Future Orb OS Integration

Project 01 is part of the Orb OS ecosystem with clear integration boundaries. Future projects: 02 Education & Career; 03 Finance & Administration; 04 Health & Well-being; 05 Family & Social; 06 Safety & Problem Resolution. Integration needs: clear API contracts; central identity compatibility; explicit data permissions; modular domain ownership; consistent event/notification infrastructure; secure cross-project communication. Do not implement these integrations in the first release.

## 19. Final Product Definition

One intelligent environment where individuals understand their situation, organize responsibilities, define ambitions, break them into milestones, convert milestones into tasks, schedule activities, manage habits, store information, track achievements, analyze productivity, and receive contextual AI assistance — a personal operating environment, not disconnected tools.

**Identity:** Orb OS — Personal Management System · Parent: Orb OS — Unified Life Operating System.
**Core mission:** "Build an intelligent personal control centre that helps individuals organize their lives, transform ambitions into actionable plans, execute responsibilities, monitor progress, and continuously improve."

**ONE PLATFORM. ONE PERSONAL CONTROL CENTRE. A BETTER ORGANIZED LIFE.**
