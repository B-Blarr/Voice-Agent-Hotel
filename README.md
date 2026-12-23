# Voice Agent Hotel

[![CI](https://github.com/B-Blarr/Voice-Agent-Hotel/actions/workflows/ci.yml/badge.svg)](https://github.com/B-Blarr/Voice-Agent-Hotel/actions/workflows/ci.yml)

**Nina** is the AI receptionist of *Hotel Elmblick*, a fictional family-run
hotel in Schöningen, Lower Saxony. She picks up the phone in German, answers
questions about rooms, prices, breakfast, arrival and house rules, checks
which rooms are free for a stay and what it costs, records booking requests and
takes callback requests for the team when a question needs a human. Guests in
the house can order a wake-up call, and Nina calls them herself at that time.

The conversation runs on ElevenLabs Agents. For data, Nina calls webhooks on my
own server, where n8n checks each request and works with PostgreSQL. The hotel
team handles the requests in a team area built with React and Django. Guests who
would rather type find the same rooms and prices on the hotel website, and an
MCP server lets Claude answer questions about Nina's calls without ever seeing a
name.

> **Live:** call Nina on the number shown on the
> [hotel website](https://elmblick.benjaminblarr.de), a German local number. The
> team area is behind a login, its screenshots are [below](#team-area). Requests
> are deleted after 30 days, wake-up calls 7 days after their time.

---

## What this project shows

- **The database enforces the rules.** n8n and the API each use their own
  role, PostgreSQL decides what each may read and change, and CI tests these
  rights on every pull request ([Security](#security), [Tests](#tests)).
- **An agent that also makes calls.** At the ordered time Nina rings the guest,
  tries again after five minutes and then hands over to the team. The database
  counts the attempts and sets the limits, so no guest is called twice for one
  attempt and nobody can use her to ring strangers all day
  ([Wake-up calls](#wake-up-calls)).
- **Stays cannot overlap.** An exclusion constraint on the date range makes
  PostgreSQL refuse a second stay in the same room, whatever writes it.
- **Signed webhooks.** The post-call webhook is checked with HMAC and a time
  limit, so tampered or outdated messages are rejected.
- **A team area that can only change a status.** React with TypeScript and a
  Django REST API with session login and CSRF, connected through a role that
  may update one column ([Team area](#team-area)).
- **A public website that cannot read a single request.** Guests check free
  rooms and send requests through an API whose database role may add a
  request but never read one, behind a rate limit and a honeypot
  ([Hotel website](#hotel-website)).
- **An MCP server that cannot leak names.** Claude reads Nina's calls and the
  open requests through four read-only tools. The database role behind them
  may read numbers, dates and statuses column by column, but no personal data.
  On the server it answers only after a login with OAuth or with the token of
  the assistant on my portfolio, which may use just two of the tools
  ([MCP server](#mcp-server)).
- **A model choice backed by measurements.** Three models, seven agent tests,
  five runs each. The suite has since grown to ten tests
  ([Model choice](#model-choice)).

---

## Architecture

<a href="docs/architecture-light.svg">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/architecture-dark.svg">
  <img alt="Architecture: a caller reaches Nina on ElevenLabs through a Telnyx SIP trunk, by phone or through the call button on the hotel website. For a due wake-up call, n8n starts a second ElevenLabs agent, which calls the guest over the same trunk and reports through Nginx whether the guest is awake, together with the data of the call. Nina's webhook tools and the signed post-call webhook reach Nginx on a Hostinger VPS, which passes only /webhook/ on to n8n. The n8n workflows work on PostgreSQL as the role hotel_app and email new requests, wake-up calls that Nina could not finish and a weekly report to the team through Gmail. I reach the n8n editor through an SSH tunnel. Website guests and the hotel team use the same React app, which Nginx serves as static files, and Nginx passes only /api/ on to the Django API. The API works on PostgreSQL as hotel_team for the team area and as hotel_web for the website, keeps its users and sessions as team_django, and hands new website requests to n8n. On my computer, Claude Desktop and Claude Code talk over stdio to the MCP server, which reads PostgreSQL through an SSH tunnel as hotel_mcp. On the VPS the same server runs in its own container, which Nginx reaches under /mcp; it answers only with a token and reads PostgreSQL as hotel_mcp over the Docker network. claude.ai, Claude Desktop and Claude Code get their token through an OAuth login there, and the Claude API calls it with a fixed token for the assistant on my portfolio. The API and the React app in the browser report errors to Sentry in the EU." src="docs/architecture-light.svg">
</picture>
</a>

Green: a call and its tool calls. Red dashed: protected connections to and from
the server (TLS, key, HMAC, session, SSH tunnel, OAuth, token). Purple dashed: error
reports.

---

## Tech stack

| Component                | Used for                                                        |
| ------------------------ | --------------------------------------------------------------- |
| ElevenLabs Agents        | Speech recognition, LLM, voice, webhook tools                   |
| Telnyx                   | German local phone number via SIP trunk, incoming and outgoing  |
| n8n 2.43                 | Webhooks, validation, database queries, wake-up calls, nightly cleanup, emails |
| PostgreSQL 16            | Rooms, occupancy, requests, calls and Django's users            |
| Django REST Framework    | Team area API with session login and CSRF, public website API, run by Gunicorn |
| React + TypeScript       | Team area and hotel website, built with Vite, React Router and Tailwind CSS |
| Docker Compose, Nginx    | Containers and reverse proxy on a Hostinger VPS, TLS from Let's Encrypt |
| Sentry (EU)              | Error reports from the API and the React app                    |
| MCP Python SDK, Uvicorn  | MCP server with read-only tools: over stdio on my computer, over Streamable HTTP with an OAuth login for claude.ai, Claude Desktop and Claude Code and with a token for the portfolio assistant |
| GitHub Actions           | Migrations, SQL, API and web tests, secret scan, deployment     |
| pytest, Vitest           | Tests of the API and of the React app                           |

---

## How it works

The sequence below follows a single booking request through the two tools it
needs, from the first question to the stored call. Nginx sits in front of n8n and only
passes `/webhook/` on. The key and the fields are checked in n8n. Callback
requests take the same path with the tool `rueckruf_aufnehmen` and the table
`rueckrufe`. Orders for a wake-up call go through `weckruf_aufnehmen` into
`weckrufe`, without an email; what happens at the ordered time follows [below](#wake-up-calls).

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

Every request from a call carries the ElevenLabs conversation ID (`anruf_id`), so
each row in the database can be traced back to the call transcript for as
long as ElevenLabs keeps it (30 days). Table and field names are German
because the hotel team works with the data; [docs/SETUP.md](docs/SETUP.md#german-names)
translates them.

### Wake-up calls

Every minute a workflow asks the database which wake-up calls are due. The
database hands each one out once per attempt and counts the attempt in the same
step.

```mermaid
sequenceDiagram
    autonumber
    participant W as n8n
    participant D as PostgreSQL
    participant N as Nina (second agent)
    participant G as Guest
    participant T as Team (Gmail)

    W->>D: weckrufe_faellig()
    D-->>W: due calls, attempt counted
    W->>N: ElevenLabs API: call this number
    N->>G: Rings, "Good morning, this is your wake-up call"
    alt Guest answers
        N->>W: Tool weckruf_ergebnis, awake
        W->>D: weckruf_erledigt(id), number deleted
        N->>G: Wishes a nice day and hangs up
    else Nobody answers, or a mailbox does
        Note over W,D: second attempt after five minutes
        W->>D: weckrufe_ans_team(), number deleted
        W->>T: Email: please wake room 108
    else Wrong person
        N->>W: Tool weckruf_ergebnis, not awake
        W->>D: weckruf_ans_team(id), number deleted
        W->>T: Email
    end
```

- **No answer needs no message.** A call counts as unanswered until Nina
  reports the guest awake. A lost connection, a mailbox or an outage at
  ElevenLabs therefore all end the same way: another attempt, then the team.
- **Nina calls the number the guest is calling from.** If it is withheld, she
  asks for one and reads it back digit by digit. She calls German landline and
  mobile numbers only; for every other number the team makes the call, and she
  tells the guest so.
- **A second agent for a different job.** It has its own short prompt
  ([`agent/wake_up_prompt.md`](agent/wake_up_prompt.md)), no knowledge base and
  one webhook tool, and runs on Haiku 5.5: a sleepy guest needs one sentence, not a
  conversation. The call ends after two minutes at the latest.

---

## Features

- Natural phone conversation in German, based on a curated knowledge base of
  the hotel ([`agent/knowledge_base.md`](agent/knowledge_base.md)). Nina
  introduces herself as an AI assistant
- Four webhook tools for the reception, and the LLM chooses the right one from the
  conversation: `verfuegbarkeit_pruefen` checks free rooms and the total price
  for dates, guests and needs like separate beds, `buchungsanfrage_aufnehmen`
  records a booking request, `rueckruf_aufnehmen` a callback request and
  `weckruf_aufnehmen` a wake-up call
- Guests in the house order a wake-up call with room, last name, day and time,
  up to seven days ahead. Nina says whether she will call herself or passes it
  on to the team, exactly as the tool answered
- Dates like "next Friday" become exact dates, phone numbers are repeated digit
  by digit, and both are confirmed before anything is saved. Prices are taken
  exactly from the tool result
- Incomplete or impossible requests are answered with `ok: false` and the
  reason, so Nina can ask for exactly what is missing
- Every booking and callback request is emailed to the team right away, and
  every call is stored
  through the signed post-call webhook
- Cost limits: a call ends after eight minutes or 30 seconds of silence.
  Because the number is public, Nina takes at most 30 calls a day and two at
  the same time, a third caller waits in a queue for up to a minute, and
  ElevenLabs has a monthly spending cap

---

## Team area

Nina takes the requests and the reception staff work through them. After
logging in, the team sees the open booking and callback requests (oldest first)
and the wake-up calls (next one first), and marks each one as soon as it is
handled.

<img src="docs/team-area-requests.webp" alt="Team area with two open booking requests. Each shows the guest, the dates, the room and the guests, the first one with its phone number and wishes unfolded, and the buttons Bestätigen and Ablehnen. Accessible room and separate beds are marked.">

<img src="docs/team-area-callbacks.webp" alt="Callback requests with phone number, when the caller can be reached, the request and when it came in, and the buttons Erledigt and Nicht erreicht." width="66%"> <img src="docs/team-area-mobile.webp" alt="The booking requests on a phone, with the buttons below each request." width="24%">

<img src="docs/team-area-wake-up-calls.webp" alt="Three open wake-up calls with day and time, room and last name, and the buttons Erledigt and Stornieren. The first one is marked as overdue, because Nina did not reach the guest and the team is asked to take over. The second one will be made by Nina, the third one by the team, with the note that the room is not occupied according to the hotel's records.">

- Booking requests are confirmed or declined, callbacks marked as done or not
  reached. Every request can be reopened after a wrong click
- Each wake-up call says who makes it: Nina, with the number of attempts so
  far, or the team. The guest's phone number is not shown
- Wake-up calls are marked as done or cancelled, and Nina does not call for a
  cancelled one. Overdue calls for the team are highlighted, a note appears if
  the room is empty according to the occupancy, and the list reloads every
  minute
- Requests for an accessible room or separate beds are highlighted, because
  they decide which room a guest can get
- Phone numbers and email addresses are links, so a callback starts with one
  tap on the phone or tablet at the reception
- Buttons are locked while a change is saved, and when the session expires,
  the login form comes back instead of an error
- Responsive from 320 px, with a visible keyboard focus and status messages
  that screen readers announce. The colours come from the Elm, the ridge the
  hotel is named after

**How it is built.** `web/` is one React app with TypeScript, Vite, React
Router and Tailwind CSS. The team area lives under `/team`, the public hotel
website under `/`. `api/` is a Django REST Framework API with two
databases: Django's own users and sessions in `team`, the hotel data in
`hotel`. The team area reaches `hotel` as the role `hotel_team`, the public
endpoints of the website under `/api/public/` as `hotel_web`, each through its
own connection. The models map English names to the German columns and never
create or change a table, because the schema belongs to the SQL migrations in
`sql/`.

---

## Hotel website

The website is the second way to reach the hotel, next to Nina. Guests see the
rooms and prices, enter their dates and guests and send a request for a room
that is free. The team gets it by email and in the team area, like a request
from a phone call.

- **One source for prices and free rooms.** The website asks the same
  database function `verfuegbarkeit()` that Nina uses, so the phone and the
  website never disagree. Prices before a search come from the same table,
  down to the note that a double room costs less for one person
- **Every room gets a state.** After a search the free rooms come first, and
  the others say why they cannot be requested: booked out, or not for the
  number of guests
- **The search lives in the address**, like `/zimmer?anreise=…&abreise=…`, so
  reloading, the back button and a shared link show the same result
- **The form checks what the API checks.** Dates, phone number and email are
  checked in the browser with the API's rules and the field at fault is
  marked. The API checks everything again and refuses a room taken in the
  meantime with `409`; the website then marks the room as booked out and says so
- **Protected without a captcha.** A request needs no login and no cookie.
  The API accepts five requests an hour per address, and a hidden field that
  only bots fill in leads to a success message that stores nothing
- **Accessible.** After every change of page or search, the focus moves to the
  new heading, and error messages are announced. Every page and state passes
  axe-core without a finding, from 320 px up
- **Nina is one tap away.** Every page shows her number with a call button.
  The number comes from a GitHub variable at build time and never enters the
  repository
- **No cookies, no tracking.** Fonts and photos are served by the site itself
- **Fictional, but honest about it.** Under the form and in the footer the site
  says that Hotel Elmblick is a fictional hotel and that a request does not
  become a booking

---

## MCP server

Nina answers guests, the MCP server answers me. In claude.ai, Claude Desktop
or Claude Code I can ask "How did Nina's calls go this week, and what is still open?",
and Claude picks the tools it needs from `mcp_server/`:

- `call_statistics`: calls, minutes, cost, ratings and what the calls led to
- `list_calls`: single calls with time, duration, outcome and rating
- `open_requests`: booking requests and callbacks the team has not handled
  yet, with how long they have been waiting, and wake-up calls with their time
- `check_availability`: free rooms and prices, through the same database
  function Nina uses on the phone

A prompt `weekly_review` bundles them into a review of the last seven days.

The server is built with the official MCP Python SDK. On my computer, Claude
Desktop and Claude Code start it over stdio, and it reaches the database on
the server through an SSH tunnel. It connects as `hotel_mcp`. That role may
read numbers, dates and statuses but not a single name, phone number, wish or
call title, nor the room of a wake-up call: PostgreSQL grants `SELECT` column
by column, and every connection is opened read-only on top. Even a bug in the server cannot hand out personal
data, and a test checks that no answer contains any. The hotel team sees names
and numbers in its team area; this server is for numbers and trends.

**On the server.** The same tools run in their own container on the VPS, as
Streamable HTTP under `elmblick.benjaminblarr.de/mcp`. Nginx passes on exactly
this path and the addresses of the login. Every request without a valid
token gets `401`, and the SDK refuses any other host name. The container reaches PostgreSQL over the
Docker network as `hotel_mcp`, so it needs no tunnel. The assistant on my
portfolio calls it through the MCP connector of the Claude API: when a
visitor asks about Nina, Claude may use `call_statistics` and
`check_availability` and answers with live figures, for example how many
calls Nina had this week or whether a room is free next weekend. The other
two tools stay off for visitors, because the open requests show the travel
dates of real requests from the website.

**Login with OAuth.** claude.ai, Claude Desktop and Claude Code connect to the
same address as a custom connector. Claude finds the sign-in on its own,
registers itself and opens a login page on `elmblick.benjaminblarr.de`. After my
password it sees all four tools and the weekly review. There is exactly one
login, mine: the hotel team keeps its team area, and visitors of my
portfolio never see this page. A connector added in claude.ai is available in
Claude Desktop too, with the same login. How the login is protected is described
under [Security](#security).

---

## Design decisions

- **Nina takes every call, the team calls back.** She is the first point of
  contact, not an overflow line. She never transfers callers or gives them
  another number to call.
- **Nina records requests and never books.** She never confirms a room, a late
  check-out or an arrival after 22:00, and she only says what actually
  happened. A request blocks no room. Confirming it in the team area changes
  its status; the stay itself would be booked in the hotel's own system.
- **Nina never says whether a room is occupied.** She cannot tell who is
  calling, so for a wake-up call she never confirms or denies that a guest stays
  there. Otherwise anyone could find out by phone who is in the house. Only the
  team sees the note about the occupancy. If a guest wants to change or cancel a
  wake-up call, Nina records a callback request.
- **Nina calls the guest's own phone.** In a real hotel she would ring the phone
  in the room; the demo has none. So a stranger could withhold their number and
  order a call to someone else's. The limits under [Security](#security) keep
  that risk small, and anyone who says it is the wrong number is not called again
  for that order.
- **Two attempts, then a human.** A missed wake-up call is worse than a missed
  booking request, so the team gets an email five minutes after the second
  attempt. A call that is the team's from the start, for example because the
  number is foreign, appears in the team area only.
- **The team cannot enter wake-up calls.** The reception of a real hotel would;
  here the team area stays limited to changing a status.
- **No payment data on the phone.** If a caller starts reading out card
  details, Nina interrupts politely.
- **The email comes after the answer.** The Send Email node sits behind the
  Respond node, so Nina never waits for the mail server, and a failed email
  cannot turn a saved request into an error for the caller. It still shows up
  as a failed execution in n8n.
- **The caller hangs up first.** As at any good reception, Nina says goodbye
  once and ends the call only after the caller has said goodbye too.
- **Validation errors return `200` with a reason.** ElevenLabs treats every
  HTTP status from 400 upwards as a broken tool, and Nina then only hears that
  the tool failed. A date in the past or a missing phone number is something
  she can fix with the caller, so the workflows answer with `ok: false` and the
  reason. Real outages still surface as errors.
- **The outcome of a call is derived, not stored.** Nina saves a request
  during the call, ElevenLabs sends the call only after it has ended. A
  foreign key from requests to calls would therefore reject every request.
  The view `anruf_ergebnisse` links them through the conversation ID instead,
  so nothing has to be labelled by hand or by the LLM.
- **Requests are deleted by age, not by status.** This demo has no real hotel
  staff, so an open request is deleted after 30 days like any other. A real hotel
  would keep open requests until the stay is over.
- **Fictional hotel, real place.** The hotel and all prices are invented; the
  directions and surroundings of Schöningen are real.

---

## Security

- **Only what is needed is public.** On the n8n subdomain, Nginx passes only
  `/webhook/` on and answers everything else with `404`, the editor included,
  which is reached through an SSH tunnel. On the elmblick subdomain it serves
  the React app and passes only `/api/`, `/mcp` and the addresses of its
  login on. Docker publishes n8n,
  the API and the MCP server on `127.0.0.1` alone, because Docker's own
  firewall rules would otherwise bypass `ufw`. PostgreSQL is published on
  `127.0.0.1` too, only for the SSH tunnel of the MCP server on my computer.
- **Least privilege.** Database and tables belong to `hotel_owner`, a role
  without login. Every service has its own role and connects only to the database
  it needs:

  | Role | Used by | May do |
  | --- | --- | --- |
  | `hotel_app` | n8n | read rooms, add and read requests, wake-up calls and calls, run six functions, four of them only to make the wake-up calls; never `UPDATE` or `DELETE` |
  | `hotel_team` | API, team area | read requests, calls and wake-up calls without the phone number, change only the column `status` |
  | `hotel_web` | API, website | read rooms and prices, add requests but never read one, so even a taken-over website API reveals no guest |
  | `hotel_mcp` | MCP server | read selected columns, change nothing |

  A stolen webhook key allows checking availability and adding requests and
  wake-up calls, within the limits below. It cannot read stored requests. The
  most an attacker could learn is that a wake-up call for a given room and time
  already exists, and in the ten minutes after Nina rang they could close that
  call or hand it to the team.
- **Outgoing calls are capped three times.** The database accepts only German
  landline and mobile numbers, no premium or service numbers, at most three open
  wake-up calls per number and ten a day that Nina makes. Beyond that the team
  makes the call. Telnyx allows calls to Germany only, two at a time, with a
  maximum price per minute and a daily limit of one dollar. ElevenLabs has its
  own daily limit and the monthly spending cap. The API key that starts calls
  lies in the n8n credentials, not in the repository.
- **A login in front of the MCP server.** Every request needs a token. The
  backend of my portfolio has a fixed one of at least 32 characters, created
  with `openssl rand -hex 32` and compared in constant time. Everything else
  gets a token only through the OAuth login, which knows one password, kept
  on the server only as a scrypt hash. After five wrong passwords from one
  address, or twenty in total, the login stays locked for 15 minutes, and
  Nginx allows twenty requests a minute per address on its addresses. Clients
  may register only with Claude's own return addresses (claude.ai, and
  `localhost` for Claude Code), and PKCE is required. Codes and tokens are
  stored only as SHA-256 hashes, by `hotel_mcp_auth`, a role that reaches
  nothing but its own schema and can change no row. An access token lasts an
  hour; a refresh token lasts 30 days and is replaced on every use, and using
  an old one again ends the whole connection. The SDK accepts only the host
  name `elmblick.benjaminblarr.de`, which blocks DNS rebinding. Even with a
  token, the tools read through `hotel_mcp` and see no personal data.
- **Authenticated webhooks.** The webhook tools send a shared key in a header, stored
  in ElevenLabs as a secret the LLM never sees. ElevenLabs cannot send a header
  after a call, so it signs the post-call webhook instead (HMAC-SHA256 over
  timestamp and raw body). n8n rejects tampered messages and messages older
  than 30 minutes with `401`.
- **Data minimisation and retention.** Only eleven fields of the post-call
  webhook are stored: no caller number, no conversation history and no
  summary, because the summary names the caller. `alte_daten_loeschen()`
  deletes requests after 30 days, wake-up calls 7 days after their time and
  calls after 90 days, because the short title the LLM writes for a call may
  contain a name. It runs every night as
  `hotel_app` but with its owner's rights (`SECURITY DEFINER` with a fixed
  `search_path`), so `hotel_app` still cannot delete a single row on its own.
  The phone number for a wake-up call is deleted from `weckrufe` as soon as
  the guest is awake, the team takes over or the call is cancelled; the functions
  for the handover, a trigger and a constraint see to that. Only when a workflow
  fails does n8n keep the execution, number included, for up to 14 days, so that
  the error can be found. ElevenLabs stores no audio and keeps the transcript
  and the caller's number for 30 days. The team
  emails stay in the mailbox and are deleted by hand after 30 days.
- **Team area.** Login with Django's session cookie instead of a token in the
  browser's storage, a CSRF token on every change, at most ten login attempts
  a minute and the same answer for an unknown user and a wrong password. The
  Django admin and the browsable API exist only while developing. Errors go to
  Sentry in the EU without user, cookies, request bodies, SQL values or local
  variables. The source maps that make them readable go to Sentry only,
  never to the server.
- **Deploy keys that can do one thing.** The key that uploads the React app
  may only run rsync into its folder, the key for the API may only start one
  script, which deploys nothing but commits from `main`. Docker runs as root
  for exactly four commands of that script.
- **Guardrails and limits.** ElevenLabs ends a call on prompt injection
  attempts and blocks sexual, harassing or violent answers. Medical, legal,
  political and religious categories stay off because they would block normal
  hotel questions (allergies, cancellation terms, the cathedral nearby).
  Self-harm stays off so that a caller in crisis is referred to 112 instead of
  being cut off.
  Secrets live only in `.env` on the server, and memory limits keep the project
  from taking memory away from other services on the same VPS.

---

## Tests

Every push to `main` and every pull request runs
[`ci.yml`](.github/workflows/ci.yml) with five jobs, all required for `main`:

- **Database:** applies every migration from `sql/` to an empty PostgreSQL 16
  and runs the SQL tests below, each inside a transaction that is rolled back
- **API:** runs the pytest suite against the same database through the real
  `hotel_team` role: nothing is visible without login, only the status can
  change, login and every change need a CSRF token, and repeated failed logins
  are blocked for the rest of the minute. A cancelled wake-up call that was
  ordered again cannot be reopened (`409`), and no answer contains the phone
  number of a wake-up call. The public website endpoints run as
  `hotel_web`: a request arrives as open, a booked-out room is refused with
  `409`, the honeypot stores nothing and the sixth request in an hour is blocked.
  A stored request is reported to n8n, and one that n8n does not take is kept
  all the same, with an error in the log that holds no guest data
- **MCP:** calls every tool through a real MCP client as `hotel_mcp` and checks
  that no answer contains a name, a phone number or a wish. A second suite starts
  the HTTP server and runs the whole OAuth login against the database, including
  wrong tokens, foreign return addresses, reused codes and refresh tokens and the
  lock after wrong passwords
- **Web:** ESLint, Prettier, Vitest with Testing Library and the production
  build with the type check. Component tests find buttons by role and label,
  the way a person or a screen reader does. The website tests replace the API
  with fixed answers and cover the search, every room state, errors of the API
  and the request form, including a room taken in the meantime. The tests of
  the wake-up calls cover who makes the call, the overdue mark, the reload every minute and the
  conflict when one is reopened
- **Hygiene:** every JSON file parses, and [gitleaks](https://github.com/gitleaks/gitleaks),
  pinned by its SHA-256, scans the whole history for secrets

| Test | What it checks |
| --- | --- |
| `01_availability.sql` | Free rooms and prices from `verfuegbarkeit()` against the demo stays, including the departure day, children, needs and guests that fit no room |
| `02_double_booking.sql` | Overlapping stays in one room are refused, arriving on the departure day of the previous guest is allowed |
| `03_privileges.sql` | `hotel_app` may only read and insert, owns nothing, and the functions are not open to every role |
| `04_call_results.sql` | `anruf_ergebnisse` derives booking request, callback or information for each call (wake-up calls in `11`) |
| `05_retention.sql` | `alte_daten_loeschen()`, called as `hotel_app`, deletes only rows older than 30 or 90 days, and wake-up calls 7 days after their time |
| `06_team_role.sql` | `hotel_team` may read requests, callbacks and calls and change only the status of a booking request or a callback |
| `07_team_database.sql` | Each role connects only to the database it needs, and Django owns only its own database `team` |
| `08_mcp_role.sql` | `hotel_mcp` may read numbers, dates and statuses but no names, phone numbers, wishes or call titles, `SELECT *` fails, and nothing can be changed |
| `09_web_role.sql` | `hotel_web` may read rooms and prices and record requests, which arrive as open, but may not read a request, set a status or change anything |
| `10_mcp_oauth.sql` | `hotel_mcp_auth` may read, add and delete in `mcp_auth` but change no row, reads no hotel table and has at most five connections, and no other role sees the schema |
| `11_wake_up_calls.sql` | Unknown rooms, times in the past, more than seven days ahead and duplicates are refused, a cancelled call can be ordered again, the occupancy note is right and hidden from `hotel_app`, and each role may do only its part |
| `12_wake_up_calls_by_nina.sql` | Which numbers Nina may call, both limits, the second attempt after five minutes, the handover to the team, the wrong person, no call handed out twice, and that the number is gone afterwards |

After a merge, two more jobs roll out the React app and the API
([docs/SETUP.md](docs/SETUP.md#8-continuous-deployment)). The agent itself is
tested in ElevenLabs (see [Model choice](#model-choice)),
the workflows with curl ([docs/SETUP.md](docs/SETUP.md#testing-the-webhook)).

---

## Model choice

Nina's behaviour is checked with ten agent tests in ElevenLabs: three tool
call tests for the parameters, four tests of a single answer and three
simulations of a full call with mocked tools. Seven of them existed when the
models were compared. Each ran five times per
model with the same simulated caller and evaluator, a small sample but enough
to show clear failures.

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
Depending on how that rule was worded, it passed between 2 and 5 of 5 runs;
Sonnet 5.5 passed with every clear wording.

Nina stays on Sonnet 5.5. For a demo with few calls the cost difference is
about a dollar a month, and a short holding phrase before each tool call
covers the longer pause. For a hotel with hundreds of calls a month, Haiku 5.5 would be the
better trade-off.

Three of the first failures were caused by the evaluator, not the agent; once
it even read the German article "ein" as a room count. Failed runs are
therefore always read before they count, and criteria are written so that they
cannot be misread.

**Before the wake-up calls went live,** all ten tests ran five times against the
draft: 49 of 50 runs passed, including all 15 of the three new
tests: the right parameters, no word about who stays in a room, and a full call
in which the guest wants to change the time afterwards. The miss was in the
complete booking request: Nina left the wish for a forest view out of her
summary, though she saved it. Five more runs of that test brought one more miss
of the same kind, so it stands at 8 of 10, a known weakness without
consequences for the guest. Two older tests had to be repaired first, because
their dates in November had passed and Nina rightly asked for the year.

**The first real wake-up call exposed a setup mistake of mine.** The guest
answered, but Nina rang again five minutes later. The tool that reports the guest
awake was not attached to the second agent, and Haiku 5.5 had failed, so
ElevenLabs had switched to another model. Since the tool is attached and the
temperature is back at the model's default, both work. A wake-up call takes about
16 seconds and costs about 2.4 US cents. The mistake cost the guest a second
ring, not a missed wake-up: when in doubt, Nina calls again.

**In production,** ElevenLabs rates every call to the reception against three
criteria ([`agent/evaluation_criteria.md`](agent/evaluation_criteria.md)): the
request was answered, handed to the team or recorded as a wake-up call, rooms and
prices came from a tool result, and what was saved had been confirmed before. A
criterion that does not apply to a call counts as passed. Wake-up calls have a
criterion of their own. Every Monday a workflow emails the team the numbers of
the week and every call that did not pass. When a call goes wrong, I read its
transcript, fix the prompt or the knowledge base and turn the case into a new
agent test. An 88-second phone call cost about 13 US cents in total.

---

## Roadmap

All eight stages are done and live:

1. Information and callback requests by phone
2. Availability and booking requests
3. Wake-up calls: ordered by phone, made by Nina, with the team as a fallback
4. Evaluation of every call
5. Team area
6. Hotel website
7. MCP server on my computer
8. MCP server on the VPS, with OAuth login

Late check-out and a table in the restaurant stay callback requests: they would
need a real booking system behind them.

---

## Setup

Setup and operations are described in [docs/SETUP.md](docs/SETUP.md): server,
database, n8n, ElevenLabs, the phone number, the team area locally and on the
server, continuous deployment, the MCP server, testing the webhooks,
evaluation queries and the project structure.
