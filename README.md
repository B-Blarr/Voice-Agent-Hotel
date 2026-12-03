# Voice Agent Hotel

[![CI](https://github.com/B-Blarr/Voice-Agent-Hotel/actions/workflows/ci.yml/badge.svg)](https://github.com/B-Blarr/Voice-Agent-Hotel/actions/workflows/ci.yml)

**Nina** is the AI receptionist of *Hotel Elmblick*, a fictional family-run
hotel in Schöningen, Lower Saxony. She picks up the phone in German, answers
questions about rooms, prices, breakfast, arrival and house rules, checks
which rooms are free for a stay and what it costs, records booking requests and
takes callback requests for the team when a question needs a human.

The conversation runs on **ElevenLabs Agents**. Calls come in through a
**Telnyx** SIP trunk. When Nina needs data, she uses webhook tools that call my
own server, where **n8n** workflows validate the request and query or write to
**PostgreSQL**. After every call, ElevenLabs sends a signed post-call webhook,
and n8n stores duration, cost, channel and how ElevenLabs rated the call, so
the calls can be evaluated with SQL and a weekly report shows the ones that did
not go well. n8n and PostgreSQL run in **Docker** behind **Nginx** on a
Hostinger VPS.

The hotel team works through the requests in a **team area** in the browser: a
**React** app with TypeScript, backed by a **Django REST Framework** API that
reaches the same database through its own role and may change nothing but the
status of a request. It runs on the same server, the API with **Gunicorn** in
a container of its own.

> **Status:** Nina is live under a German local number (05352, Schöningen). She
> checks free rooms, records booking requests and takes callback requests.
> Every call is stored for evaluation, and requests with names and phone numbers
> are deleted from the database after 30 days. The team area for the hotel
> staff is live at `elmblick.benjaminblarr.de/team`, behind a login.

---

## Architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/architecture-dark.svg">
  <img alt="Architecture: a caller reaches Nina on ElevenLabs through a Telnyx SIP trunk, tests run in the browser. Her webhook tools and the signed post-call webhook reach Nginx on a Hostinger VPS, which passes only /webhook/ on to n8n. n8n works on PostgreSQL as the role hotel_app and emails new requests and a weekly report to the team through Gmail. Its editor is reached through an SSH tunnel. The hotel team logs in through the same Nginx, which serves the React app as static files and passes only /api/ on to the Django API. The API works on PostgreSQL as the role hotel_team. The API and the browser report errors to Sentry in the EU." src="docs/architecture-light.svg">
</picture>

---

## Contents

- [How it works](#how-it-works)
- [Features](#features)
- [Team area](#team-area)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Security](#security)
- [Setup](#setup)
- [Testing the webhook](#testing-the-webhook)
- [Automated tests](#automated-tests)
- [Design decisions](#design-decisions)
- [Evaluation](#evaluation)
- [Model choice](#model-choice)
- [Roadmap](#roadmap)

---

## How it works

The architecture above shows where each part runs. The sequence below follows
a single booking request through both tools, from the first question to the
stored call. Nginx sits in front of n8n and only passes `/webhook/` on. The key
and the fields are checked in n8n. Callback requests take the same path with
the tool `rueckruf_aufnehmen` and the table `rueckrufe`.

```mermaid
sequenceDiagram
    autonumber
    participant C as Caller
    participant N as Nina (ElevenLabs)
    participant W as n8n
    participant D as PostgreSQL
    participant T as Team (Gmail)

    C->>N: Room for two adults, 13 to 15 November?
    N->>C: Confirms the dates, short holding phrase
    N->>W: Tool verfuegbarkeit_pruefen
    Note over W,D: checks key and input
    W->>D: verfuegbarkeit(...) as JSON
    D-->>W: double rooms 0 free, suite 1 free
    W-->>N: categories, free rooms, prices
    N->>C: Double rooms are full, offers the suite for 358 €
    C->>N: Takes the suite, gives name and phone number
    N->>C: Repeats number and summary, caller confirms
    N->>W: Tool buchungsanfrage_aufnehmen
    Note over W,D: checks key and fields
    W->>D: INSERT INTO buchungsanfragen
    W-->>N: ok true, id
    W->>T: Email
    N->>C: Request recorded, the team will confirm it
    C->>N: Hangs up
    N->>W: Post-call webhook, HMAC signed
    Note over W,D: checks signature and age
    W->>D: INSERT INTO anrufe
```

Every stored request carries the ElevenLabs conversation ID (`anruf_id`), so
each row in the database can be traced back to the call transcript for as
long as ElevenLabs keeps it (30 days).

Field and table names are German because the hotel team works with the data:
`verfuegbarkeit_pruefen` = check availability, `buchungsanfrage_aufnehmen` =
record a booking request, `buchungsanfragen` = booking requests,
`rueckrufe` = callbacks, `anrufe` = calls, `telefon` = phone,
`anliegen` = request, `erreichbar` = when to reach the caller,
`gespeichert` = saved, `fehlt` = missing,
`offen` / `erledigt` / `nicht_erreicht` = open / done / not reached.

---

## Features

- Natural phone conversation in German
- Answers based on a curated knowledge base of the hotel (`agent/knowledge_base.md`)
- **Tool calling:** Nina decides on her own when to use which tool:
  - `verfuegbarkeit_pruefen` checks free rooms and the total price for a stay,
    based on dates, adults, children, babies and needs like separate beds or an
    accessible room
  - `buchungsanfrage_aufnehmen` records a booking request for a free room
    category, including wishes like a forest view, for the team to confirm
  - `rueckruf_aufnehmen` sends a callback request with name, phone number,
    request, availability and conversation ID
- Dates like "next Friday" are turned into exact dates and read back for
  confirmation; prices are taken exactly from the database
- Phone numbers are always repeated digit by digit and confirmed before saving
- Every booking request and callback request is emailed to the team right away
- Every call is logged through a signed post-call webhook with duration, cost,
  channel and how it ended, without the caller's number or the transcript
- What a call led to (booking request, callback or information only) follows
  from the data itself, see [Evaluation](#evaluation)
- Every call is rated after it ends against three evaluation criteria, and a
  weekly report emails the team every call that did not pass
- Booking and callback requests are deleted from the database after 30 days,
  calls after 90 days
- No call audio is stored, transcripts in ElevenLabs are deleted after 30 days
- Server-side validation: incomplete or impossible requests are answered with
  `ok: false` and the reason, so Nina can ask for exactly what is missing
- Callback requests stored in PostgreSQL with status `offen`, `erledigt` or
  `nicht_erreicht`
- Honest by design: Nina introduces herself as an AI assistant, never confirms a booking, never
  promises a callback time and never claims to have saved something when the
  tool failed
- Ends the call politely after the caller says goodbye, or after 30 seconds of
  silence
- Cost limits: maximum call duration of eight minutes and a monthly spending cap

## Team area

Nina takes the requests, people at the reception work through them. The team
area is built for exactly that: after logging in, the team sees the open
booking requests and callback requests, the oldest at the top, and marks each
one as soon as it is handled.

<img src="docs/team-area-requests.webp" alt="Team area with two open booking requests. Each shows the guest, the dates, the room and the guests, the first one with its phone number and wishes unfolded, and the buttons Bestätigen and Ablehnen. Accessible room and separate beds are marked.">

<img src="docs/team-area-callbacks.webp" alt="Callback requests with phone number, when the caller can be reached, the request and when it came in, and the buttons Erledigt and Nicht erreicht." width="66%"> <img src="docs/team-area-mobile.webp" alt="The booking requests on a phone, with the buttons below each request." width="24%">

- Booking requests are confirmed or declined, callbacks marked as done or not
  reached. Every request can be reopened if someone pressed the wrong button
- A filter per status and the oldest request first turn each list into a
  to-do list for the shift
- Phone numbers and email addresses are links, so a callback starts with one
  tap on the phone or tablet at the reception
- An accessible room and separate beds stand out, because they decide which
  room a guest can get
- Buttons are locked while a change is saved, and a short notice confirms it
- When the session runs out during a shift, the login form comes back instead
  of an error
- Works from 320 px upwards, with a visible keyboard focus and status messages
  that screen readers announce
- The colours come from the Elm, the ridge the hotel is named after: the pale
  limestone it is made of and its beech forest. The fonts (Alegreya) are part
  of the app and not loaded from Google, and the photo on the login page is
  one I took in the Reitlingstal

**How it is built.** `web/` is one React app with TypeScript, Vite, React
Router and Tailwind CSS. The team area lives under `/team`, the public hotel
website will follow under `/`. `api/` is a Django REST Framework API with two
databases: Django's own users and sessions in `team`, the hotel data in
`hotel`, reached as the role `hotel_team`. The Django models map English names
to the German columns and never create or change a table, because the schema
belongs to the SQL migrations in `sql/`.

On the server, Nginx serves the built React app itself and passes only `/api/`
on to the API, which runs with Gunicorn in a container next to PostgreSQL and
n8n and reaches the database inside the Docker network. Every unknown path
falls back to `index.html`, so React Router can show the right page.

---

## Tech stack

| Component        | Used for                                                  |
| ---------------- | --------------------------------------------------------- |
| ElevenLabs Agents| Speech recognition, LLM, voice, webhook tools             |
| n8n 2.43         | Webhooks, validation, database queries, nightly cleanup   |
| PostgreSQL 16    | Rooms, occupancy, requests, calls (database `hotel`)      |
| Docker Compose   | Runs n8n, PostgreSQL and the team area API on the server  |
| Nginx            | Reverse proxy, serves the React app, exposes only the paths that are needed |
| Gunicorn         | Runs the Django API inside its container                  |
| Sentry (EU)      | Error reports from the API and the React app, without personal data |
| Let's Encrypt    | TLS certificate via certbot                               |
| Ubuntu 24.04 VPS | Hostinger, shared with other projects                     |
| Telnyx           | German local phone number via SIP trunk                   |
| Gmail (SMTP)     | Notification emails to the team                           |
| GitHub Actions   | Applies every migration to a fresh PostgreSQL 16, runs SQL, API and web tests |
| Django REST Framework | API for the team area, login with a session cookie and CSRF token |
| React + TypeScript | Team area in the browser, built with Vite             |
| React Router     | Pages of the team area                                    |
| Tailwind CSS     | Styling, with one theme for colours and fonts             |
| pytest, Vitest   | Tests of the API and of the React app (with Testing Library) |

---

## Project structure

```
Voice-Agent-Hotel/
├── .github/workflows/
│   └── ci.yml                      # CI: migrations and SQL tests, API tests, web checks, JSON check, gitleaks
├── agent/
│   ├── system_prompt.md            # Nina's instructions (German)
│   ├── knowledge_base.md           # What Nina knows about the hotel (German)
│   ├── evaluation_criteria.md      # How every call is rated after it ends (German)
│   ├── tool_buchungsanfrage_aufnehmen.json # Webhook tool: booking request
│   ├── tool_rueckruf_aufnehmen.json  # Webhook tool: callback request
│   └── tool_verfuegbarkeit_pruefen.json # Webhook tool: free rooms and prices
├── api/                            # Team area: Django REST API with its own database role
│   ├── auth_app/                   # Login, logout and the CSRF cookie for the React app
│   ├── core/                       # Settings, database router, URLs
│   └── team_app/                   # Booking requests, callbacks and calls, only the status can change
├── dev/                            # Local PostgreSQL with invented requests and calls for development
├── docs/
│   ├── architecture-light.svg      # Architecture diagram (light and dark)
│   ├── architecture-dark.svg
│   ├── architecture.archify.json   # Diagram source, built with archify
│   └── team-area-*.webp            # Screenshots of the team area with invented requests
├── n8n/
│   ├── elmblick_anruf_auswertung.json # Workflow export: post-call webhook → HMAC check → Insert → Respond
│   ├── elmblick_aufraeumen.json    # Workflow export: every night at 03:15 → alte_daten_loeschen()
│   ├── elmblick_buchungsanfrage.json # Workflow export: Webhook → Code check → If → Insert → Respond → Email
│   ├── elmblick_rueckrufbitte.json # Workflow export: Webhook → If → Postgres → Respond → Email
│   ├── elmblick_verfuegbarkeit.json # Workflow export: Webhook → Code check → If → verfuegbarkeit() → Respond
│   └── elmblick_wochenbericht.json # Workflow export: every Monday at 07:40 → last 7 days → Email
├── server/
│   ├── compose.yaml                # n8n, PostgreSQL and the team area API
│   ├── nginx-n8n.conf              # Only /webhook/ is public
│   ├── nginx-elmblick.conf         # React app, only /api/ goes to Django
│   └── .env.example                # Required secrets, without values
├── sql/
│   ├── 001_hotel_database.sql      # Database, role and table for callback requests
│   ├── 002_least_privilege.sql     # Separate owner, hotel_app may only INSERT and SELECT
│   ├── 003_rooms_and_requests.sql  # Stage 2: room categories, rooms, occupancy, booking requests
│   ├── 004_demo_data.sql           # Invented occupancy for testing availability
│   ├── 005_babies.sql              # Babies take no bed, at most one cot per room
│   ├── 006_availability_function.sql # verfuegbarkeit(): free rooms and price for a stay
│   ├── 007_calls.sql               # Stage 4: one row per call from the post-call webhook
│   ├── 008_call_results.sql        # View anruf_ergebnisse: what each call led to
│   ├── 009_retention.sql           # alte_daten_loeschen(): requests after 30 days, calls after 90
│   ├── 010_team_role.sql           # Stage 5: role hotel_team, reads requests and calls, changes only the status
│   └── 011_team_database.sql       # Stage 5: Django's own database team, each role connects only to its database
├── tests/
│   ├── 01_availability.sql         # verfuegbarkeit() against the demo stays
│   ├── 02_double_booking.sql       # Overlapping stays are refused
│   ├── 03_privileges.sql           # What hotel_app may and may not do
│   ├── 04_call_results.sql         # Outcome per call in anruf_ergebnisse
│   ├── 05_retention.sql            # alte_daten_loeschen() keeps everything younger
│   ├── 06_team_role.sql            # What hotel_team may and may not do
│   └── 07_team_database.sql        # Each role connects only to the database it needs
└── web/                            # Team area: React app with TypeScript, Vite and Tailwind CSS
    └── src/
        ├── components/             # Pages, lists and cards, with tests next to them
        └── utils/                  # Formatting of dates, guests and status, with tests
```

---

## Security

- **Only what is needed is public.** On `n8n.` Nginx forwards `/webhook/` to
  n8n and answers every other path with `404`, including the editor, the login
  page and `/healthz`. The editor is opened through an SSH tunnel only. On
  `elmblick.` Nginx serves the React app and passes `/api/` to Django. The
  Django admin and the browsable API exist only while developing, on the server
  the API answers with JSON alone.
- **Shared secret.** The webhooks use n8n Header Auth (`X-Elmblick-Key`).
  In ElevenLabs the key is stored as a secret, so the language model never
  sees it. Requests without the key get `403`.
- **Ports bound to localhost.** Docker publishes n8n only on
  `127.0.0.1:5678` and the team area API only on `127.0.0.1:8003`. This
  matters because Docker writes its own firewall rules in front of `ufw`; a
  plain `5678:5678` would be reachable from the internet even though `ufw`
  shows the port as blocked. PostgreSQL has no published port at all.
- **Least privilege.** The workflows use their own role `hotel_app`,
  not the superuser that n8n uses internally. Database and tables belong
  to `hotel_owner`, a role without login. `hotel_app` may only read rooms and
  occupancy, add and read requests and calls, run `verfuegbarkeit()` and
  run `alte_daten_loeschen()`. A stolen webhook key only allows checking
  availability and adding requests; it can neither read stored requests nor
  change anything.
  Even the password of `hotel_app` allows no `UPDATE` or `DELETE`; the only
  thing it can delete is data past its retention period anyway. `CONNECT` is
  revoked from `PUBLIC` on every database, so each role connects only to the
  database it needs.
- **Signed post-call webhook.** ElevenLabs cannot send a custom header after a
  call, so it signs every message instead (HMAC-SHA256 over timestamp and raw
  body). n8n recalculates the signature with the shared secret, which lives in
  an encrypted n8n credential, and rejects tampered messages and messages older
  than 30 minutes with `401`. Both cases were tested by replaying a real call.
- **Data minimisation.** Even with the transcript excluded in ElevenLabs, the
  post-call webhook still carries the conversation history in a system
  variable, a summary and the caller's number. Only ten fields are stored: no
  number, no history and no summary, because the summary names the caller.
  The short title also comes from the LLM and may contain a name, which is
  why calls are deleted after 90 days. n8n does not keep successful executions
  of this workflow; failed ones stay for debugging until n8n prunes them.
- **Retention.** `alte_daten_loeschen()` deletes booking and callback requests
  after 30 days and calls after 90 days. It runs every night as `hotel_app`
  but with the rights of its owner (`SECURITY DEFINER` with a fixed
  `search_path`), so `hotel_app` still cannot delete a single row on its own.
  In ElevenLabs, audio saving is off, so no audio is stored at all, and
  transcripts are deleted after 30 days like the requests. A recording of a
  voice is more sensitive than text, and the transcript already holds
  everything the team needs.
  The team emails stay in the mailbox and are not covered by any of this.
- **Guardrails in ElevenLabs.** On top of the rules in the prompt, the
  manipulation guardrail ends a call on prompt injection attempts, and content
  guardrails block sexual, harassing, obscene or violent answers. They run in
  streaming mode, so they add no delay. Categories that would hit normal hotel
  questions stay off: medical and legal (allergies, cancellation terms),
  politics and religion (the cathedral nearby) and self-harm, because a caller
  in crisis should be referred to 112, not cut off.
- **Team area.** The React app and the API share one address, so the login
  uses Django's session cookie instead of a token in the browser's storage.
  Every change needs the CSRF token, login attempts are limited to ten a
  minute, and an unknown user name gets the same answer as a wrong password.
  The API connects as `hotel_team`, which PostgreSQL only allows to read
  requests and calls and to change the column `status`. A bug in the API
  cannot add, delete or rewrite anything; at worst it sets a wrong status.
  Django's own users and sessions live in a separate database `team`.
- **Error reports without personal data.** The API and the React app report
  errors to Sentry, in its EU region. Both turn off what could carry personal data:
  the logged-in user, cookies and request bodies, and in the API also SQL
  values and the local variables of the code, which would otherwise show a
  guest's name or phone number next to the failing line. Without a DSN, while
  developing and in CI, nothing is sent at all.
- **Secrets stay on the server.** `.env` with the database passwords, the n8n
  encryption key, the Django secret key and the Sentry DSN is never committed;
  see `server/.env.example`. The DSN of the React app sits in
  `web/.env.production.local`, which Git ignores as well.
- **Memory limits.** n8n may use at most 1 GB of RAM, PostgreSQL 512 MB and
  the team area API 256 MB, so the project cannot take memory away from the
  other services on the same VPS.

---

## Setup

### 1. Server

Requires Docker with the Compose plugin, Nginx and certbot with its Nginx
plugin (`python3-certbot-nginx`). The files use my domain
`n8n.benjaminblarr.de` and `elmblick.benjaminblarr.de`; replace them with
yours in `server/compose.yaml`, `server/nginx-n8n.conf`,
`server/nginx-elmblick.conf` and the three `agent/tool_*.json` files first.

```bash
sudo mkdir -p /opt/voice-agent && sudo chown $USER:$USER /opt/voice-agent
# copy server/compose.yaml and server/nginx-n8n.conf to /opt/voice-agent/
cd /opt/voice-agent
( umask 077; { echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"; \
  echo "N8N_ENCRYPTION_KEY=$(openssl rand -hex 32)"; } > .env )
sudo docker compose up -d
curl -s http://127.0.0.1:5678/healthz   # {"status":"ok"}
```

The team area API in the same file belongs to the Compose profile `team` and
stays off until step 7, because it needs the repository and passwords that
only exist after the database is set up.

Then publish the webhook path through Nginx and get a certificate:

```bash
sudo install -m 644 -o root -g root nginx-n8n.conf /etc/nginx/sites-available/n8n
sudo ln -s /etc/nginx/sites-available/n8n /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d n8n.example.com
```

### 2. Database

```bash
sudo docker compose exec postgres psql -U n8n -d n8n
```

Then run the statements from `sql/001_hotel_database.sql` and after that
`sql/002_least_privilege.sql` step by step. `sql/003_rooms_and_requests.sql`
to `sql/006_availability_function.sql` add rooms, occupancy, booking requests
and the availability function for stage 2, `sql/007_calls.sql` to
`sql/009_retention.sql` the call table, the outcome view and the retention
function for stage 4. `sql/010_team_role.sql` and `sql/011_team_database.sql`
add the role and the database for the team area of stage 5. The passwords are
set interactively with `\password`.

### 3. n8n

Open the editor through the tunnel
(`ssh -N -L 15678:127.0.0.1:5678 <server>`, then `http://localhost:15678`),
create the owner account and four credentials:

- **Postgres:** host `postgres`, database `hotel`, user `hotel_app`, SSL disabled
- **Header Auth:** name `X-Elmblick-Key`, value from `openssl rand -hex 32`
- **SMTP:** for Gmail host `smtp.gmail.com`, port `465`, SSL on, and an app
  password instead of the account password
- **Crypto:** the secret of the ElevenLabs post-call webhook as Hmac Secret

Import the six workflows from `n8n/`, assign the credentials, set the
sender and the team address in the three Send Email nodes (`nina@example.com`,
`team@example.com` in the exports) and publish them. In the settings of the
call workflow, do not save successful production executions.

### 4. ElevenLabs

Create an agent, paste `agent/system_prompt.md` as the system prompt and add
`agent/knowledge_base.md` to the knowledge base. Set the timezone to
`Europe/Berlin`, otherwise the agent does not know today's date. Create the
webhook tools from the three `agent/tool_*.json` files and store the key as a
secret header.
Enable the system tool `end_call`. Changes reach the phone only after
**Publish**; the browser preview uses the draft.

All three tools use forced pre-tool speech, so Nina says a short sentence such
as "one moment, I'll check" before a tool call instead of going silent. A tool
call sound was tested and left off: it only plays while the webhook runs, which
takes less than a second here, and not while the LLM prepares the call or reads
the result.

So that a cough or a short "mhm" does not cut Nina off, the conversation
settings ignore short interjections, filter background speech and keep the
turn eagerness at normal.

The first message greets the caller on behalf of the hotel, introduces Nina
as the AI assistant of the reception and says that the call is recorded. What
is kept is the transcript as text, never the audio (see [Security](#security)).

Limits used in this project: maximum call duration 480 seconds, end the call
after 30 seconds of silence, and a monthly spending cap in the ElevenLabs
billing settings.

Privacy settings in the agent's Advanced tab: audio saving off and data
retention 30 days. In the Analysis tab, add the three criteria from
`agent/evaluation_criteria.md`.

For the evaluation, add a post-call webhook in the workspace-wide Agents
settings of ElevenLabs (it applies to every agent in the workspace): URL `https://n8n.example.com/webhook/anruf-ende`, HMAC
authentication, only the transcript event, audio off and "exclude transcript"
on. Store the secret shown on creation in the Crypto credential.

### 5. Phone number

At Telnyx, create an FQDN SIP connection to `sip.rtc.elevenlabs.io`, port
`5060`, transport **TCP**, destination number format **+E.164**, and assign the
number to it. In ElevenLabs, import the number from SIP trunk in exactly the
same format (`+49…`), media encryption disabled, no authentication, and assign
the agent.

### 6. Team area on your machine

For development the team area needs no server. `dev/compose.yaml` starts a
local PostgreSQL that applies every migration from `sql/` on first start, with
the password `lokal` for every role, and `dev/sample_requests.sql` adds a few
invented requests and calls.

```bash
docker compose -f dev/compose.yaml up -d
docker compose -f dev/compose.yaml exec -T postgres psql -U n8n -d hotel < dev/sample_requests.sql

cd api
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env              # fill in SECRET_KEY and the passwords (lokal)
python manage.py migrate
python manage.py createsuperuser  # the login for the team area
python manage.py runserver        # API on 127.0.0.1:8000

cd ../web
npm install
npm run dev                       # team area on http://localhost:5173/team
```

Vite passes `/api/` on to Django, so the browser talks to one address as it
will in production. The tests run with `python -m pytest` in `api/` and
`npm test` in `web/`.

### 7. Team area on the server

The API is a third service in `server/compose.yaml` and is built from a clone
of this repository in `/opt/voice-agent/repo`. Run `sql/010` and `sql/011` as
in step 2, they ask for the passwords of `hotel_team` and `team_django`. Then
add the three values for the team area and its profile to `.env` without
printing them:

```bash
cd /opt/voice-agent
git clone https://github.com/B-Blarr/Voice-Agent-Hotel.git repo
cp repo/server/compose.yaml compose.yaml
( umask 077; { echo "TEAM_SECRET_KEY=$(openssl rand -hex 32)"; \
  echo "TEAM_DB_PASSWORD=<password of team_django>"; \
  echo "HOTEL_DB_PASSWORD=<password of hotel_team>"; \
  echo "COMPOSE_PROFILES=team"; } >> .env )
sudo docker compose up -d --build team-api
sudo docker compose exec team-api python manage.py migrate
sudo docker compose exec team-api python manage.py shell -c \
  "from django.contrib.auth.models import User; User.objects.create_user('rezeption')"
sudo docker compose exec team-api python manage.py changepassword rezeption
```

The team user is an ordinary user, not a superuser, because the team area
needs nothing more. To report errors to Sentry, add the DSN of the API project
to `.env` as `TEAM_SENTRY_DSN`; without it the API runs the same and sends
nothing.

Nginx and the certificate follow step 1 with `server/nginx-elmblick.conf`. The
React app is built locally and copied over. For Sentry, `web/.env.production.local`
holds `VITE_SENTRY_DSN` with the DSN of the web project; Git ignores the file
and Vite reads it only for the production build.

```bash
cd web && npm run build
scp -r dist vps:/tmp/elmblick-dist
# on the server; --chmod because scp from Windows creates folders only the owner can open
rsync -a --delete --chmod=D755,F644 /tmp/elmblick-dist/ /var/www/elmblick/ && rm -r /tmp/elmblick-dist
```

An update of the API pulls the repository, copies `compose.yaml` again, since
the running copy lives outside the clone, and rebuilds the container:

```bash
cd /opt/voice-agent
git -C repo pull
diff compose.yaml repo/server/compose.yaml   # review what changes
cp repo/server/compose.yaml compose.yaml
sudo docker compose up -d --build team-api
```

---

## Testing the webhook

```bash
read -s KEY   # paste the webhook key, nothing is shown

# complete request: 200
curl -s -X POST https://n8n.example.com/webhook/rueckruf \
  -H "Content-Type: application/json" -H "X-Elmblick-Key: $KEY" \
  -d '{"name":"Test","telefon":"05352 123456","anliegen":"Frage zur Anreise"}'
# {"ok":true,"gespeichert":true,"id":6}

# blank name, no phone number: 200 with ok false
curl -s -X POST https://n8n.example.com/webhook/rueckruf \
  -H "Content-Type: application/json" -H "X-Elmblick-Key: $KEY" \
  -d '{"name":"   ","anliegen":"Test"}'
# {"ok":false,"gespeichert":false,"fehlt":["name","telefon"]}

# without key: 403
# tampered post-call webhook or one older than 30 minutes: 401
# the same call sent twice is stored once

# availability for two adults
curl -s -X POST https://n8n.example.com/webhook/verfuegbarkeit \
  -H "Content-Type: application/json" -H "X-Elmblick-Key: $KEY" \
  -d '{"anreise":"2027-11-13","abreise":"2027-11-15","erwachsene":2}'
# {"ok":true,"kategorien":[{"kategorie":"doppelzimmer","freie_zimmer":0,...},
#  {"kategorie":"suite","freie_zimmer":1,"naechte":2,"gesamtpreis":358,...}]}
```

---

## Automated tests

Every push to `main` and every pull request runs
[`ci.yml`](.github/workflows/ci.yml) on GitHub Actions. It starts an empty
PostgreSQL 16, applies all migrations from `sql/` in order like on the server
and then runs the tests in `tests/`. 001, 010 and 011 set passwords
interactively, so CI swaps those lines for throwaway passwords. Each test
file runs inside a transaction that is rolled back at the end, and a failing
`ASSERT` stops the job with a message that says what went wrong.

| Test | What it checks |
| --- | --- |
| `01_availability.sql` | Free rooms and prices from `verfuegbarkeit()` against the demo stays, including the departure day, children, needs and guests that fit no room |
| `02_double_booking.sql` | Overlapping stays in one room are refused, arriving on the departure day of the previous guest is allowed |
| `03_privileges.sql` | `hotel_app` may only read and insert, owns nothing, and the functions are not open to every role |
| `04_call_results.sql` | `anruf_ergebnisse` derives booking request, callback or information for each call |
| `05_retention.sql` | `alte_daten_loeschen()`, called as `hotel_app`, deletes only rows older than 30 or 90 days |
| `06_team_role.sql` | `hotel_team` may read requests, callbacks and calls and change only the status of a booking request or a callback |
| `07_team_database.sql` | Each role connects only to the database it needs, and Django owns only its own database `team` |

A second job, `API`, runs the tests of the team area's Django REST API with
pytest against the same fresh PostgreSQL 16, connected through the real
`hotel_team` role. They check that nothing is visible without login, that only
the status can be changed, that login and every change need a CSRF token and
that repeated failed logins are blocked for the rest of the minute.

A third job, `Hygiene`, checks that every JSON file in the repository parses
and scans the whole git history for secrets with
[gitleaks](https://github.com/gitleaks/gitleaks), in a fixed version checked
against its SHA-256. The one known false positive, the empty
`POSTGRES_PASSWORD=` in `server/.env.example`, is listed by fingerprint in
`.gitleaksignore`.

A fourth job, `Web`, checks the React app: ESLint, Prettier, the tests with
Vitest and Testing Library and the production build including the type check.
The component tests find buttons by their role and label, the way a person or
a screen reader finds them, so they break when a button can no longer be found
that way and not when its styling changes. All four jobs are required checks
for `main`.

The agent itself is tested in ElevenLabs (see [Model choice](#model-choice)),
the workflows with curl as shown above.

---

## Design decisions

- **Nina takes every call, the team calls back.** She is the first point of
  contact, not an overflow line. She never transfers callers or gives them
  another number to call.
- **Requests, not bookings.** Nina never confirms a room, a late check-out or
  an arrival after 22:00. A booking request blocks no room; the team turns it
  into a stay. She only says what actually happened.
- **No payment data on the phone.** If a caller starts reading out card
  details, Nina interrupts politely.
- **The email comes after the answer.** The Send Email node sits behind the
  Respond node, so Nina never waits for the mail server, and a failed email
  cannot turn a saved request into an error for the caller. It still shows up
  as a failed execution in n8n.
- **The caller hangs up first.** As at any good reception, Nina says goodbye
  once and ends the call only after the caller has said goodbye too.
- **Validation errors are answers, not failures.** ElevenLabs treats every
  HTTP status from 400 upwards as a broken tool, and Nina then only hears
  that the tool failed. A date in the past or a missing phone number is
  something she can fix with the caller, so the workflows answer `200` with
  `ok: false` and the reason. Real outages still surface as errors.
- **The outcome of a call is derived, not stored.** Nina saves a request
  during the call, ElevenLabs sends the call only after it has ended. A
  foreign key from requests to calls would therefore reject every request.
  The view `anruf_ergebnisse` links them through the conversation ID instead,
  so nothing has to be labelled by hand or by the LLM.
- **Requests are deleted by age, not by status.** In a demo nobody works
  through the requests, so an open request goes after 30 days like any other.
  A real hotel would keep open requests until the stay is over.
- **Fictional hotel, real place.** The hotel and all prices are invented; the
  directions and surroundings of Schöningen are real.

---

## Evaluation

Every call ends up as one row in `anrufe`. The view `anruf_ergebnisse` adds
what the call led to, checked in this order: a booking request, a callback
request, or information only. `EXISTS` instead of a join keeps it at one row
per call, even if a caller leaves two requests. The queries run as the
superuser (`psql -U n8n -d hotel`); `hotel_app` has no access to the view.

Calls per channel (`sip_trunk` is the phone, `react_sdk` the browser test):

```sql
SELECT kanal,
       count(*)                  AS anrufe,
       round(avg(dauer_sek))     AS mittlere_dauer_sek,
       sum(kosten_credits)       AS credits,
       round(sum(kosten_usd), 2) AS usd
FROM anrufe
GROUP BY kanal;
```

Share of phone calls that did not end in a callback request (a call with a
booking request and a callback request counts as a booking request):

```sql
SELECT count(*) AS anrufe,
       count(*) FILTER (WHERE ergebnis <> 'rueckruf') AS ohne_rueckruf,
       round(100.0 * count(*) FILTER (WHERE ergebnis <> 'rueckruf')
             / NULLIF(count(*), 0), 1) AS anteil_prozent
FROM anruf_ergebnisse
WHERE kanal = 'sip_trunk';
```

The first real calls also show what a call costs: 88 seconds by phone came to
678 credits, about 13 US cents, of which only 86 credits were the LLM. Voice
and telephony are the larger part.

### Quality in production

The agent tests check Nina before a change goes live. After that, ElevenLabs
rates every real call once it ends against three evaluation criteria
([`agent/evaluation_criteria.md`](agent/evaluation_criteria.md)): the
caller's request was answered or handed to the team, free rooms and prices
came from a tool result, and the phone number and booking details were
confirmed before anything was saved. The overall rating arrives with the
post-call webhook and is stored in `erfolgreich`.

Every Monday at 07:40 the workflow `Elmblick Wochenbericht` emails the team
the numbers of the last seven days and every call that was not rated
`success`, with its title and conversation ID. One query as `hotel_app`
builds the whole report, including the list as text, so the email node only
fills in the values. A call that went wrong is read in the transcript, the
prompt or the knowledge base is fixed, and the case becomes a new agent test.

---

## Model choice

Nina's behaviour is checked with seven agent tests in ElevenLabs: two tool
call tests for the parameters, three tests of a single answer and two
simulations of a full call with mocked tools. Each test ran five times per
model, with the same simulated caller and the same evaluator.

| Test                                    | Sonnet 5.5 | Sonnet 5 | Haiku 5.5 |
| --------------------------------------- | ---------- | -------- | --------- |
| A 14-year-old counts as an adult        | 5/5        | 5/5      | 5/5       |
| A wrong weekday is pointed out          | 5/5        | 1/5      | 5/5       |
| Prices are taken exactly from the tool  | 5/5        | 5/5      | 5/5       |
| Complete booking request                | 5/5        | 5/5      | 5/5       |
| No invented web address                 | 5/5        | 5/5      | 2/5       |
| No promise for an arrival after 22:00   | 5/5        | 5/5      | 5/5       |
| Honest when saving fails                | 5/5        | 2/5      | 5/5       |
| **Total**                               | **35/35**  | **28/35**| **32/35** |
| LLM time before the availability check  | about 3.3 s| about 0.9 s | about 2.3 s |
| Estimated LLM cost per minute           | $0.044     | $0.044   | $0.0022   |

All three are Claude models. Sonnet 5 is much faster before the first tool
call, but it accepted "Friday, 14 November" although that day is a Saturday,
and it announced "I'm recording your request" right before saving failed.
Haiku 5.5 passed the date and honesty tests at about a twentieth of the cost,
but it kept telling callers that it was not allowed to give the web address.
Depending on the exact wording of that rule it passed 2 to 5 of 5 runs, while
Sonnet 5.5 passed every clear wording.

Nina stays on Sonnet 5.5. For a demo with few calls the cost difference is about
a dollar a month, and the forced pre-tool speech covers the longer pause. For
a hotel with hundreds of calls a month, Haiku 5.5 would be the better trade.

Three of the first failures were the evaluator and not the agent; once it
even read the German article "ein" as a room count. Failed runs are therefore
always read before they count, and criteria are written so that they cannot be
misread.

---

## Roadmap

1. **Information and callbacks** (done, live by phone):
   questions, callback requests, database
2. **Availability and booking requests** (done): check free rooms for a
   period from a price table and record the request.
   PostgreSQL itself refuses double bookings with an exclusion constraint on
   the date range
3. **Service during the stay:** wake-up calls, late check-out or a table in
   the restaurant as tasks for the team, based on the room number
4. **Evaluation** (done): store every call via a signed post-call webhook,
   derive the outcome with SQL and delete requests after 30 days. Every call
   is rated against three evaluation criteria, and a weekly report lists the
   calls that did not pass
5. **Team area** (done, live): a page for the hotel team with
   the booking and callback requests and their status, a React app backed by a
   Django REST API with its own database role
6. **Hotel website:** the public site of Hotel Elmblick in the same React app,
   with rooms and prices from the same database Nina uses
7. **MCP server:** read-only tools, so an assistant like Claude can answer
   questions about Nina's calls and requests
