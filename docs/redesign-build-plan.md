# Redesign build plan

The prototype (all screens, 7 roles) is the target. This plan turns it into the real app one step at a time. Each step is one branch and one pull request, small enough to test in Replit with `npm test` and publish on its own.

## Done: step 0, app frame (branch `app-shell`)

- Side menu stays in place while the page scrolls. Three states: full, icons only, hidden. `[` key or the top bar button switches it, and the choice is remembered.
- On phones the menu opens as a drawer.
- Top bar: breadcrumb, search (Ctrl K), Thinking, notifications bell, account menu (profile, dark mode, language, sign out).
- Recent projects in the side menu.
- The breadcrumb replaces the Organization / Program line above the project name.

Before merging: PR #22 (organization logo) changes the side menu logo too. Merge #22 first, then bring `app-shell` up to date and keep the logo in the new brand row.

## Steps

| # | Step | What changes | Roles to check | Size |
|---|------|--------------|----------------|------|
| 1 | Shared parts | One page header (title, status, actions), one tab bar, one empty state, one table style, one side panel. Every later step uses these. | all | M |
| 2 | Today (home) | One screen per role: what needs me now, what is at risk, what is due this week. Replaces the widget-only dashboard as the first screen. Widgets stay as an option. | all 7 | L |
| 3 | Inbox | Rename Notifications to Inbox. One list of things to act on (reviews, approvals, mentions) with filters and mark-done. | all | M |
| 4 | Projects list | Table and cards views, saved filters, health, progress, next milestone, owner. | PM, program, PMO, viewer | M |
| 5 | Project header and tabs | New project header with health, dates and key numbers. Tab order: Overview, Plan, Review, Logs, Meetings, Updates, Documents, Reports, Closure. Thinking stays in the top bar. | PM, viewer, auditor | M |
| 6 | Project Overview | Summary, milestones, top risks, decisions due, recent changes. | PM, viewer | M |
| 7 | Plan / Schedule | Gantt and list views with the task side panel. | PM | L |
| 8 | Review | AI findings queue: accept, edit, reject, with Undo toast. | PM | M |
| 9 | Logs (risks, issues, decisions, changes) | One shared table layout for all logs, filters, side panel to edit. | PM, auditor | M |
| 10 | Meetings, Updates, Documents | Same list plus side panel pattern. | PM | M |
| 11 | Reports | New global Reports page (status pack, portfolio report) plus project Reports tab. No global page exists today. | PMO, program, viewer | L |
| 12 | Portfolio and programs | Portfolio health grid, program roll-up, Structure screen. | PMO, program, admin | L |
| 13 | Calendar | Month and agenda views across projects. | all | S |
| 14 | Settings | You and Organization sections (already decided), restyled with the shared parts. Project settings stay inside each project. | admin, all | M |
| 15 | Auditor views | Read-only screens with audit trail links. | auditor | S |
| 16 | Super admin | Restyle `admin.html` to match the new frame. | super admin | M |
| 17 | Polish pass | Arabic layout, phone layout, dark mode, keyboard access, empty and error states on every screen. | all | M |

S = about a day, M = 2 to 3 days, L = about a week.

## Order and why

1. Step 1 first: shared parts keep every later screen consistent and make each step smaller.
2. Steps 2 to 4 next: they are the first screens every user sees.
3. Steps 5 to 10: the project workspace, where project managers spend most time.
4. Steps 11 to 13: the PMO and program views.
5. Steps 14 to 17: settings, auditors, super admin and the final polish.

## Checks for every step

- `npm test` passes in Replit.
- Each of the 7 roles sees only what it should (viewer and auditor are read-only).
- English and Arabic, light and dark, desktop and phone.
- No hard-coded colors (tokens only), house punctuation in all texts, every text in both languages.
- Publish only after the pull request is merged to main.

## Open decisions

- Rename Notifications to Inbox (step 3)?
- Keep Agents and Widgets in the side menu, or move them under Settings or Today?
- Global Reports page (step 11): which reports come first?
