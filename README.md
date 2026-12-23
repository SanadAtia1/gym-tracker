# Gym Tracker

A full-stack workout tracker for lifters who train on a custom split. Build your own program, log every set, and see what you lifted last time right when you're about to lift it again.

**Live demo:** https://repandlog.com  
**Stack:** Node.js · Express 5 · SQLite (better-sqlite3) · Resend (transactional email)

## Screenshots

| Home | Progress |
|---|---|
| ![Home view: the Start today's workout banner, the workout day and session history cards, and the Manage split panel open](docs/homepage.png) | ![Progress view: max weight chart for incline dumbbell bench press](docs/progress.png) |

<table>
  <tr>
    <th>On a phone</th>
    <th>Sign up</th>
  </tr>
  <tr>
    <td width="32%"><img src="docs/mobile.png" alt="Home view on a phone, with the Start today's workout button docked at the bottom"></td>
    <td><img src="docs/signup.png" alt="The create-account card, with a panel to switch back to sign-in"></td>
  </tr>
</table>

<table>
  <tr>
    <th>Try the demo</th>
    <th>Account settings</th>
  </tr>
  <tr>
    <td width="50%" valign="top"><img src="docs/demo.png" alt="The New here? panel on the sign-in screen, with Sign up and Try the demo buttons"></td>
    <td width="50%"><img src="docs/account.png" alt="The account panel: profile with workout, set and device counts, display name, email, change password, active devices, export workout history, sign out, and a danger zone with delete account"></td>
  </tr>
</table>

---

## Features

**Try it without signing up**
- **"Try the demo"** on the sign-in screen opens a private sample account with twelve weeks of training on a 4-day split, so the history, progress charts and heatmap have data from the first click. Each visitor gets their own account, so one visitor's edits never show up for another. A demo account can't be signed into with a password, is deleted when you sign out, and is purged after 24 hours. Creating them is rate-limited per IP and capped overall.

**Training**
- **Custom splits:** choose a split length from 1 to 14 days; it's saved to your account and follows you across devices.
- **Per-day programming:** assign exercises to workout days with their own target sets and reps. The same lift can have different prescriptions on different days (for example, heavy squats on Day 1 and volume squats on Day 4).
- **One-tap start:** "Start today's workout" resumes today's session if there is one, or starts the next day in your split after your last workout. If today is already fully logged, it opens that session instead. You can still pick any day by hand, for example to skip one.
- **Multi-set logging:** each lift opens a row per target set, prefilled with your last weight and the target reps. Adjust a row, use "Add set" (it copies the last row), then "Log sets" saves all of them in one go. One session per date.
- **Last performance at a glance:** each exercise shows your most recent logged weight and reps, even if you last did it on a different split day.
- **Session notes:** attach an optional note to any session, such as cues, how it felt, or what to change next time.
- **Session history:** pull up any past date to see what you did. Open a lift to edit or remove single sets, or delete it from the session. "Continue workout" picks up the lifts not logged yet, and an empty session can be started or deleted.
- **Progress charts:** chart any lift over time by max weight, volume (weight × reps), or estimated 1RM (Epley formula).
- **Consistency heatmap:** a calendar of the year where each training day is shaded by how many sets you logged. Click a day to open that session, and step between years with the arrows.
- **Rest timer:** tick a set's ✓ as you finish it and the rest timer starts, while the sets are still logged together with "Log sets". You can also start it from the header. Sets you've typed or ticked are saved in the browser, so a reload doesn't lose them. The timer has ±15s controls, a Done button that closes it, and a default length you choose. It counts to a fixed end time, so it stays accurate when your phone locks, and it picks up again after a reload. It beeps and vibrates when rest is over, then closes itself after 5 seconds.
- **History-safe edits:** removing an exercise from a day only detaches it; your logged history is preserved. Sessions that contain logs can't be deleted by accident. An exercise that is on no day and has no logs is cleaned up automatically.

**Frontend**
- Built with plain HTML, CSS, and JavaScript, with DOM rendering and `fetch` calls to the REST API and no frontend framework or build step.
- Single-page flow with Home and Progress views, an animated sign-in / sign-up card, and in-page password-recovery and reset-password views.
- Progress charts and the heatmap are drawn with hand-built SVG and DOM, with no charting library.
- Inline editing and delete confirmations for exercises and logs, so you never leave the page mid-workout.
- Dark, responsive layout (CSS Grid and Flexbox) with a dedicated mobile breakpoint, so it works at the gym on a phone. On small screens the "Start today's workout" button docks to the bottom of the screen.
- Respects the operating system's reduced-motion setting.
- Accessible touches: labeled form controls and an `aria-live` region for status and error notifications.
- Session dates use the browser's local calendar date, so late-night workouts aren't shifted by UTC.

**Account settings**
- The round button with your initial in the header opens an account panel. It slides in from the right on a computer and up from the bottom on a phone.
- **Profile:** your name, email, when you joined, and counts of your workouts, logged sets and signed-in devices.
- **Display name:** edit it in place; the header updates straight away.
- **Change password:** asks for your current password. This device stays signed in and every other device is signed out.
- **Active devices:** see how many devices are signed in and sign out all the others in one tap.
- **Export workout history:** download every logged set as a CSV file (date, split day, exercise, set, weight, reps, session notes) to open in Excel or Google Sheets. Text cells that would run as spreadsheet formulas are escaped.
- **Delete account:** needs your password and typing DELETE, then removes the account and all of its data.
- **Demo accounts** see a trimmed panel: no email, password, device or delete options (signing out already deletes a demo), and a prompt to create a real account.

**Accounts and security**
- Email and password sign-up with **email verification** required before first sign-in.
- **Password reset** via a one-hour, single-use emailed link. Resetting revokes all existing sessions on every device.
- Passwords hashed with **scrypt** and a unique per-user salt, compared in constant time.
- Session, verification, and reset tokens are random 256-bit values; only their **SHA-256 digests** are stored, so a leaked database can't be used to hijack accounts.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- **Layered rate limiting** with tighter limits on login, password-recovery, and the account settings that check your password.
- Generic responses (and equal hashing time) on sign-up, login, resend, and forgot-password so the API doesn't reveal which emails have accounts. Signing up with an email that already has an account sends that owner a "you already have an account" email instead.
- Signing up again with an email that is still unverified replaces the pending signup and cancels its link, so nobody can pre-register someone else's email with a password they know.
- **Security headers** on every response: a strict `Content-Security-Policy`, clickjacking protection, `nosniff`, `Referrer-Policy`, and HSTS in production.
- Every query is scoped to the signed-in user, so one user can't read or modify another's data by guessing IDs.
- Production config is validated at startup; the server refuses to boot with missing email or URL settings.
- An hourly cleanup removes expired sessions and tokens, and unverified accounts older than 7 days, so an abandoned signup doesn't hold an email address forever.

---

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime / server | Node.js, Express 5 |
| Database | SQLite via `better-sqlite3` (WAL mode, foreign keys enforced) |
| Email | Resend REST API |
| Rate limiting | `express-rate-limit` |
| Config | `dotenv` |
| Frontend | Vanilla HTML, CSS, and JavaScript (no framework), served statically from `public/` |

---

## Project Layout

```
app.js                 Express setup: middleware, rate limits, mounts the routers
db.js, schema.sql      SQLite connection, schema and in-place migrations
lib/                   Server helpers
  auth.js              Password hashing, session cookies, one-time tokens, requireAuth
  email.js             Verification and password-reset emails (Resend, or logged in dev)
  queries.js           Ownership checks and SQL shared between routes
  demo.js              Seeded, throwaway demo accounts
  validation.js        Input parsing and the { success, message } error helper
  security-headers.js  CSP and other browser-protection headers
  rate-limits.js, config.js, purge.js
routes/                One router per area: auth, account (settings), exercises (split), sessions (+ logs), progress
public/
  index.html
  css/                 One file per UI section; responsive.css must load after the others
  js/                  ES modules, no build step; main.js is the entry point
```

---

## Data Model

```
users ──┬── auth_sessions
        ├── email_verification_tokens
        ├── password_reset_tokens
        ├── exercises ──┬── junction (day ↔ exercise, target sets/reps)
        │               └── logs (weight, reps)
        └── sessions ───────┘
```

- `exercises` is a user's personal lift library.
- `junction` is the many-to-many link between workout days and exercises, and stores the per-day sets/reps targets.
- `sessions` is one workout on one date, with an optional note; `logs` are the individual weight/reps entries inside it. A unique index allows only one session per user per date.
- All child tables use `ON DELETE CASCADE`, and `CHECK` / `UNIQUE` constraints enforce valid data at the database level. Indexes cover the lookups that run on nearly every request.
- `db.js` runs small in-place migrations on startup: it moves set/rep targets from `exercises` onto `junction`, adds the `notes` column, and adds the one-session-per-date index. If a database already has duplicate dates, it reports them instead of merging them.

---

## API Overview

**Auth (public):**

| Method | Route | Purpose |
|---|---|---|
| POST | `/auth/signup` | Create an unverified account and send a verification email |
| GET | `/auth/verify?token=` | Consume the verification link and sign in |
| POST | `/auth/login` | Sign in (verified accounts only) |
| POST | `/auth/demo` | Create a seeded demo account and sign in to it |
| POST | `/auth/logout` | Delete the server-side session (and the account, if it's a demo) |
| GET | `/auth/me` | Restore the signed-in user from the cookie |
| POST | `/auth/resend-verification` | Send a fresh verification link |
| POST | `/auth/forgot-password` | Send a password reset link |
| POST | `/auth/reset-password` | Set a new password and revoke all sessions |

**App (requires sign-in):**

Every response has the form `{ success, message, ...data }`, and errors use a matching HTTP status (400 invalid input, 403 wrong current password or not allowed for a demo account, 404 not found or not yours, 409 conflict).

| Method | Route | Purpose |
|---|---|---|
| PATCH | `/users/me/split` | Update split length |
| GET | `/days/:day` | Exercises for a day with their latest logged performance |
| POST | `/exercises` | Create or reuse an exercise and assign it to a day |
| PATCH | `/exercises/:id` | Rename an exercise or update a day's targets |
| DELETE | `/days/:day/exercises/:id` | Remove an exercise from a day (history kept) |
| POST | `/sessions` | Start a session for a chosen day (lets you skip ahead in the split) |
| POST | `/sessions/start-today` | Resume today's session, or start the next day in the split |
| PATCH | `/sessions/:id/notes` | Save or clear a session note |
| GET | `/sessions/:date` | Session and logs for a date |
| GET | `/sessions/:id/day/:day` | Exercises not yet logged in a session |
| DELETE | `/sessions/:id` | Delete an empty session |
| POST | `/logs/batch` | Log one or more sets for an exercise in one transaction |
| PATCH | `/logs/:id` | Edit a log |
| DELETE | `/logs/:id` | Delete a log |
| GET | `/progress/exercises` | Exercises that have logged sets |
| GET | `/progress/exercises/:id` | Per-session max weight, volume, and estimated 1RM |
| GET | `/progress/consistency?year=` | Training days for the heatmap |
| GET | `/account` | Profile and stats for the account panel |
| PATCH | `/account` | Change your display name |
| POST | `/account/password` | Change your password (signs out other devices) |
| POST | `/account/sign-out-others` | Sign out every other device |
| GET | `/account/export` | Download your workout history as CSV |
| DELETE | `/account` | Delete your account and all its data (password and `DELETE` confirmation required) |

---

## Getting Started

**Requirements:** Node.js 20+ (check `better-sqlite3`'s supported versions) and npm.

```bash
git clone https://github.com/SanadAtia1/gym-tracker.git
cd gym-tracker
npm install
cp .env.example .env
npm start
```

Open http://localhost:3000.

In development, no email provider is needed — leave `RESEND_API_KEY` unset in `.env`. Verification and password-reset links are printed to the server console (and returned to the frontend) so you can test the full flow locally.

### Environment Variables

| Variable | Required in production | Description |
|---|---|---|
| `NODE_ENV` | yes | Set to `production` to enable Secure cookies and startup checks |
| `PORT` | no | Defaults to `3000` |
| `APP_URL` | yes | Public base URL, must start with `https://`; used in emailed links |
| `RESEND_API_KEY` | yes | API key from [Resend](https://resend.com) |
| `EMAIL_FROM` | yes | Sender, e.g. `Gym Tracker <noreply@yourdomain.com>` |
| `TRUST_PROXY` | recommended | Set to `true` behind a reverse proxy so rate limiting sees real client IPs |
| `DB_PATH` | recommended | Path to the SQLite file; point it at persistent storage |

In production, point `DB_PATH` at a persistent disk or volume (SQLite is a single file) and run a single instance.
