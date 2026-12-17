# ShootBoard

A booking and delivery tracker for a photo and video studio, built with MongoDB, Express, React and Node.js.

## The problem

During wedding season, a small studio has to juggle three things at once:

1. **Who is shooting where.** A studio has a few photographers and videographers. Two clients can want the same person on the same day, and a double-booking is only noticed when it is too late.
2. **Where each job stands.** A booking moves from enquiry to confirmed, shot, editing and finally delivered. Without one place to see this, finished shoots sit in editing and nobody notices.
3. **What was promised.** Clients are told when their album and video will be ready. Late deliveries are the most common complaint.

The idea comes from my family's photo and video studio in Visakhapatnam. ShootBoard gives the studio one screen for all three: it refuses a crew double-booking when a booking is confirmed, moves every booking through a fixed pipeline, and shows late deliveries on the dashboard.

## Features

- **Bookings**: create, edit, search and filter by status, event type and date range, with paging. Filters are kept in the URL, so a filtered list can be bookmarked.
- **Upcoming and past views**: the bookings list opens on upcoming shoots (today onwards), with a toggle to past ones, newest first. The dashboard's status links show all dates, so their counts match.
- **Status pipeline** with enforced rules:
  - enquiry → confirmed → shot → editing → delivered, and enquiry or confirmed → cancelled. Any other move is refused.
  - A booking needs at least one crew member before it can be confirmed.
  - A shoot cannot be marked as shot before its date.
  - Delivered and cancelled bookings are locked. Only enquiries can be deleted, so the studio keeps a record of real work.
  - Every move is stored in the booking's history with who made it, when, and an optional note.
- **Crew double-booking check**: when a booking is confirmed, or a confirmed booking's date, slot or crew changes, the server looks for another booking that holds the date (confirmed, shot, editing or delivered) on the same day, in an overlapping slot, with the same person. Only enquiries and cancelled bookings leave the date free. A full-day shoot overlaps both morning and evening. The error names the person and the booking they are already on.
- **Delivery due dates** are worked out from the event type (for example 45 days after a wedding, 14 after a birthday) and recalculated when the date or type changes.
- **Dashboard**: bookings per status, late deliveries with days late, confirmed shoots in the next 7 days, and each crew member's load for the next 30 days (MongoDB aggregation pipelines).
- **Crew**: add people with a role, mark them inactive when they leave (they are never deleted, because old bookings refer to them).
- **Accounts**: the first account sets up the studio. After that, only a signed-in member can add logins. Passwords are hashed with bcrypt, and sessions use JWTs.

No prices are stored. That is deliberate: this is an operations tool, and the studio keeps quotes separately.

## Screenshots

| Dashboard | Bookings |
| --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Bookings](docs/screenshots/bookings.png) |

| Double-booking refused | Booking form validation |
| --- | --- |
| ![Clash](docs/screenshots/clash.png) | ![Validation](docs/screenshots/validation.png) |

## Technologies

| Layer | Choice | Why |
| --- | --- | --- |
| Database | MongoDB 7 with Mongoose 9 | Bookings are documents with a nested history; aggregation pipelines power the dashboard |
| API | Node.js 22+, Express 5 | Express 5 passes errors from async handlers to the error middleware without wrappers |
| Validation | Zod 4 | One schema per request shape; returns every invalid field at once |
| Auth | bcryptjs, jsonwebtoken | Hashed passwords, stateless sessions |
| Security headers | helmet, cors | Safe defaults; CORS limited to the client origin |
| Frontend | React 19, React Router 7, Vite 8 | Plain CSS, no UI library, so every part of the UI is in this repo |
| Tests | Vitest, Supertest, mongodb-memory-server, Testing Library | API tests run against a real MongoDB started in memory |
| CI | GitHub Actions | Tests and build on Node 22 and 24 |

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[React pages] --> API[lib/api.js<br/>token + JSON + errors]
  end
  API -- "/api/*" --> Vite[Vite dev proxy]
  Vite --> Express
  subgraph Server
    Express[app.js] --> MW[requireAuth<br/>validate zod schema]
    MW --> Routes[routes/<br/>auth, crew, bookings, dashboard]
    Routes --> Rules[lib/rules.js<br/>pipeline, slots, due dates]
    Routes --> Checks[services/bookingChecks.js<br/>crew exists, clash check]
    Routes --> Models[Mongoose models<br/>User, Crew, Booking]
    Routes -. errors .-> EH[errors.js<br/>one JSON error shape]
  end
  Models --> DB[(MongoDB)]
```

```
server/src
  app.js               builds the Express app (used by server.js and by tests)
  server.js            connects to MongoDB and starts listening
  config.js            settings from environment variables
  lib/rules.js         business rules as plain functions: pipeline, slots, due dates
  lib/dates.js         calendar-day helpers and the studio's "today"
  models/              User, Crew, Booking (with history, indexes, virtuals)
  validators/          zod schemas for every request body and query
  middleware/          auth (JWT), validate (zod), errors (404 + error handler)
  services/            database checks: crew available, crew clashes
  routes/              auth, crew, bookings, dashboard
  seed.js              a month of demo data relative to today
server/tests           API and rule tests (in-memory MongoDB)
client/src
  lib/                 api helper, auth context, useApi hook, labels and date formatting
  components/          Layout, StatusBadge, ErrorBanner
  pages/               Login, Dashboard, Bookings, BookingForm, BookingDetail, Crew
```

### Design decisions

- **Rules live in one file.** `lib/rules.js` has the pipeline, slot overlap and due dates as plain functions with no database access, so they are unit tested on their own and the API and seed script share them.
- **The server tells the UI which moves are allowed.** Each booking comes with a `nextStatuses` field, so the buttons on the detail page always match what the server will accept.
- **Calendar days, not timestamps.** Event dates are stored as midnight UTC, so "19 Dec" is the same value on any server, and the UI formats them in UTC. "Today" is worked out in the studio's time zone (`STUDIO_TZ`, default Asia/Kolkata), because a server in UTC would think it is still yesterday until 05:30 in India.
- **One error shape.** Every error is `{ error: { message, details? } }`, with details as `{ field, message }`, so the forms can show each message under its field.
- **400 vs 409.** 400 means the request itself is malformed. 409 means it is well formed but breaks a rule given the current state (a clash, a skipped step, editing a delivered booking).
- **Edits send only changed fields.** The form sends a PATCH with just what changed, so editing the venue of an old booking is not blocked by a crew member who has since been marked inactive.

## API

All routes except `/api/health` and the auth routes need `Authorization: Bearer <token>`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | /api/auth/setup-status | `{ needsSetup }`: true when no account exists |
| POST | /api/auth/register | First account (open), or a colleague's account (signed in) |
| POST | /api/auth/login | Returns `{ user, token }` |
| GET | /api/auth/me | The signed-in user |
| GET | /api/crew | Crew list (`?active=true` for bookable people) |
| POST | /api/crew | Add a crew member |
| PATCH | /api/crew/:id | Edit, or mark active / inactive |
| GET | /api/bookings | List with `status`, `eventType`, `from`, `to`, `q`, `when` (`upcoming`, `past` or `all`, default `all`), `page`, `limit` |
| POST | /api/bookings | Create (always starts as an enquiry) |
| GET | /api/bookings/:id | One booking with crew and history |
| PATCH | /api/bookings/:id | Edit details (re-checks clashes once the booking holds a date) |
| POST | /api/bookings/:id/status | Move along the pipeline `{ status, note? }` |
| DELETE | /api/bookings/:id | Delete an enquiry |
| GET | /api/dashboard | Counts, late deliveries, next 7 days, crew load |

## Setup and installation

You need Node.js 22.12 or newer and MongoDB (Docker, a local install, or a free MongoDB Atlas cluster).

```bash
git clone https://github.com/kratos0718/shootboard.git
cd shootboard
npm install
cp server/.env.example server/.env
```

Start MongoDB, for example with Docker:

```bash
docker compose up -d mongo
```

Or point `MONGO_URI` in `server/.env` at any MongoDB you have.

## Running the application

```bash
npm run seed   # optional: demo crew and a month of bookings around today
npm run dev    # API on http://localhost:5050, web app on http://localhost:5173
```

Open http://localhost:5173. With the demo data, sign in as `admin@shootboard.test` / `Password123`. Without it, the login page asks you to set up the studio and create the first account.

The API uses port 5050 rather than 5000 because macOS uses port 5000 for AirPlay Receiver.

## Tests

```bash
npm test
```

- **Server (52 tests)**: every rule in `lib/rules.js`, and the API against a real MongoDB started in memory. The tests check the database after each write, not only the status code. They cover validation errors, auth, filters and paging (including the upcoming/past filter and how it combines with from/to), every pipeline rule, each clash case (full day against morning, morning and evening on the same day, cancelled bookings freeing the crew, re-checks after edits, a shot booking still holding its crew) and the dashboard numbers.
- **Client (9 tests)**: the API helper (token, error shape, sign-out on 401, network failure), the login page (setup mode, error message) and the bookings page (upcoming by default, the past toggle, all dates from a dashboard link).

To check that the tests catch real mistakes, the slot-overlap rule was broken on purpose: both the rule test and the clash test failed, as they should.

## AI development experience: Code0

I used Code0 (VS Code extension 2.3.4) with Claude as the provider, mostly in Planned mode, to add the upcoming/past view on the branch `feature/upcoming-view`. My rule was simple: Code0 proposes, I check it against the code or the running app, then I accept it or send it back. Every commit with Code0's code carries `Co-authored-by: Code-Zero`, so `git log` shows exactly what it wrote.

![Code0's plan for the upcoming/past view](docs/code0/plan.png)

**1. Understanding the booking lifecycle.** I asked Code0 to trace a booking from the React form to MongoDB: create, confirm, and the double-booking check.
- *How it helped:* a complete walk-through in 25 seconds, with files, functions and line numbers (`handleSubmit` at BookingFormPage.jsx:69, the status route at bookings.js:119, both `assertNoClash` calls).
- *What I checked:* every cited line with `grep -n`.
- *Outcome:* all correct, except that it said the clash check is called from "three places" and then listed the two that exist.

**2. Building the upcoming/past view.** I described the feature (a `when` filter on GET /api/bookings and a toggle on the Bookings page) and asked for a plan first.
- *How it helped:* the plan validated `when` with zod, kept the API default at `all` so old tests still pass, combined `when` with an explicit from/to instead of overwriting it, and sorted past bookings newest first. Its own plan check noticed the first draft had no test commands, and it resubmitted. After I approved it, Code0 built two tasks as two commits on my branch and ran both test suites.
- *What I checked:* I read the diff, re-ran the tests and the build, and clicked through the running app.
- *Outcome:* the server logic was right, but I found two bugs that the tests could not see. The dashboard's status links now opened the upcoming-only list, so Shot showed 0 bookings while the dashboard counted 2, and an empty upcoming list said "No bookings yet". I sent both back to Code0. It fixed them, and I confirmed the fix in the browser.

![Approving the plan and choosing the branch to build on](docs/code0/build-on-branch.webp)

**3. Tests for the new filter (Test Writer).** I asked for supertest tests in the style of the existing ones.
- *How it helped:* four tests using the existing helpers (upcoming includes today and excludes yesterday, past is newest first, the default returns both, a bad value is a 400). It also said what it had not covered: `when` together with from/to.
- *What I checked:* I broke the route three ways on purpose to see whether the tests notice.
- *Outcome:* I kept all four and added a fifth for the gap it named. That turned out to matter: "ignore `to` for upcoming" was caught only by the added test.

**4. Hunting for bugs (Bug Hunter).** I pointed it at the booking routes and the clash check, with a focus on double-booking and dates.
- *How it helped:* it found a real bug I had missed. Only confirmed bookings counted in the clash check, so once a job was marked shot, the same crew member could be confirmed on another booking for that day and slot. It also raised the known check-then-save race, and it checked the date code and found nothing wrong there.
- *What I checked:* both findings against the code, and its line references.
- *Outcome:* Code0 fixed the first one test-first. The new test failed with 200 before the change and passed after it. The race is listed under known limitations below.

**5. Reviewing the branch (PR Reviewer).** I asked for a review of `feature/upcoming-view` against `main`.
- *How it helped:* verdict "ready to raise". It verified its two notes against the code before reporting them: the new page logic had no client tests, and the "all dates" view is one-way.
- *Outcome:* I added client tests for the Bookings page. The one-way view is a known limitation for now.

**What I took from it.** Code0 was fastest at reading and explaining code and at turning a precise request into a plan. Its suites passed every time, but the tests it ran only covered what it changed, so a green run never meant done: the dashboard bug lived in a file it had not touched. Small, specific requests with a test command in the plan gave the best results. One thing to watch: a new chat seemed to start in Auto mode, and one fix went in without a plan until I switched back to Planned.

## Known limitations

- **Two confirmations at the same moment.** The clash check reads and then writes. Two people confirming clashing bookings at the same instant could both succeed. For a studio with one or two people at the desk this is unlikely, but the proper fix is a unique index on a crew-day-slot reservation or a transaction.
- **Token in localStorage.** Simple, but readable by any script on the page. An httpOnly cookie would be safer.
- **No login rate limiting** and no password reset yet.
- **One role.** Every signed-in member can do everything; there are no owner or staff permissions.
- **Delivery days are set in code** (`DELIVERY_DAYS` in `lib/rules.js`), not from a settings page.
- **Search uses a regular expression** on name, venue and phone. Fine for a studio's data, but a text index would be needed at a larger scale.
- **One time zone per installation** (`STUDIO_TZ`).
- **"All dates" is a one-way view.** A dashboard link opens the list on all dates; the toggle then goes to upcoming, and getting back to all dates needs the link again. Raised by the PR review; a three-way Upcoming / Past / All control would fix it.

## License

MIT
