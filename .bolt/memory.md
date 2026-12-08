# Project memory

## Product intent & audience

- Official registration and management platform for the Algiers Cybersecurity Competition.
- Public-facing interface in Arabic (RTL); audience: competition participants and event administrators.
- Core flows: multi-step participant registration, automated age calculation/verification, guardian authorization for minors, unique registration number generation, secure document storage, countdown to the event, and an admin dashboard at `/admin` for managing participants, statuses, settings, export, and printing.

## Brand personality & voice

- Official and trustworthy tone (cybersecurity competition, institutional context), communicated in Arabic.

## Visual design & UX direction

- React + Vite (vite-react), Tailwind CSS, lucide-react icons; `@/` path alias for imports.
- Multi-step registration form UX; admin dashboard is a protected route (`/admin`) with re-authentication checks on revisit.
- Dynamic registration status display (open/closed) and countdown feature in the UI.
- Destructive admin actions (e.g., deleting a registration) require explicit confirmation.

## Decisions, constraints & rationale

- Supabase is the backend: real-time database, Auth for the admin account (no passwords stored in the site), private storage for participant documents.
- Data API grants were locked down to minimal required tables/roles; only public registration flow remains open; participant data and documents protected via RLS.
- Age verification and guardian licensing logic handled server-side (database-level validation), not just UI checks.
- Admin deletion privileges enforced at the database level.
- Admin password can be changed from inside the dashboard.
- Tech stack constrained by `.bolt/prompt` (JSX, Tailwind, lucide-react; avoid extra packages unless necessary).

## Open questions & assumptions

- Automated email sending is not yet implemented (no mail service configured).
- Native Excel/PDF export not yet enabled (no dedicated export library installed).
- Admin account must be created via Supabase Auth with an official email; creation flow handled from the admin screen.