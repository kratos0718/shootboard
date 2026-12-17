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
- **Status pipeline** with enforced rules:
  - enquiry → confirmed → shot → editing → delivered, and enquiry or confirmed → cancelled. Any other move is refused.
  - A booking needs at least one crew member before it can be confirmed.
  - A shoot cannot be marked as shot before its date.
  - Delivered and cancelled bookings are locked. Only enquiries can be deleted, so the studio keeps a record of real work.
  - Every move is stored in the booking's history with who made it, when, and an optional note.
- **Crew double-booking check**: when a booking is confirmed, or a confirmed booking's date, slot or crew changes, the server looks for another confirmed booking on the same day, in an overlapping slot, with the same person. A full-day shoot overlaps both morning and evening. The error names the person and the booking they are already on.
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
| GET | /api/bookings | List with `status`, `eventType`, `from`, `to`, `q`, `page`, `limit` |
| POST | /api/bookings | Create (always starts as an enquiry) |
| GET | /api/bookings/:id | One booking with crew and history |
| PATCH | /api/bookings/:id | Edit details (re-checks clashes if confirmed) |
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

- **Server (46 tests)**: every rule in `lib/rules.js`, and the API against a real MongoDB started in memory. The tests check the database after each write, not only the status code. They cover validation errors, auth, filters and paging, every pipeline rule, each clash case (full day against morning, morning and evening on the same day, cancelled bookings freeing the crew, re-checks after edits) and the dashboard numbers.
- **Client (7 tests)**: the API helper (token, error shape, sign-out on 401, network failure) and the login page (setup mode, error message).

To check that the tests catch real mistakes, the slot-overlap rule was broken on purpose: both the rule test and the clash test failed, as they should.

## AI development experience: Code0

<!-- filled in from the Code0 sessions -->

## Known limitations

- **Two confirmations at the same moment.** The clash check reads and then writes. Two people confirming clashing bookings at the same instant could both succeed. For a studio with one or two people at the desk this is unlikely, but the proper fix is a unique index on a crew-day-slot reservation or a transaction.
- **Token in localStorage.** Simple, but readable by any script on the page. An httpOnly cookie would be safer.
- **No login rate limiting** and no password reset yet.
- **One role.** Every signed-in member can do everything; there are no owner or staff permissions.
- **Delivery days are set in code** (`DELIVERY_DAYS` in `lib/rules.js`), not from a settings page.
- **Search uses a regular expression** on name, venue and phone. Fine for a studio's data, but a text index would be needed at a larger scale.
- **One time zone per installation** (`STUDIO_TZ`).

## License

MIT
