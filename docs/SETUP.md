# Setup and operations

How to run Voice Agent Hotel yourself, test it and evaluate its calls. What the
project is and why it is built this way is in the [README](../README.md).

- [Setup](#setup)
- [Testing the webhook](#testing-the-webhook)
- [Evaluation queries](#evaluation-queries)
- [Project structure](#project-structure)
- [German names](#german-names)

---

## Setup

### 1. Server

Requires Docker with the Compose plugin, Nginx and certbot with its Nginx
plugin (`python3-certbot-nginx`). The files use my domains
`n8n.benjaminblarr.de` and `elmblick.benjaminblarr.de`; replace them with
yours in `server/compose.yaml`, `server/nginx-n8n.conf`,
`server/nginx-elmblick.conf` and the five `agent/tool_*.json` files first.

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

Then publish the webhook path through Nginx and get a certificate. The Nginx
files include the security header snippets `security-headers.conf` and
`security-headers-upstream.conf` from `/etc/nginx/snippets/`. They are shared
with the other sites on my server and are not part of this repository; provide
your own or remove the `include` lines.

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
add the role and the database for the team area of stage 5,
`sql/012_mcp_role.sql` the read-only role of the MCP server (step 9),
`sql/013_web_role.sql` the role of the hotel website,
`sql/014_mcp_oauth.sql` the role and tables for the login to the MCP server
(step 9), `sql/015_wake_up_calls.sql` the wake-up calls, and
`sql/016_wake_up_calls_by_nina.sql` and `sql/017_wake_up_call_handover.sql` what
Nina needs to make them herself. The passwords are set interactively with `\password`.

Once continuous deployment is set up (step 8), every migration you run also goes
into the list `sql_applied`, one line per file. The deploy stops as long as one is
missing.

### 3. n8n

Open the editor through the tunnel
(`ssh -N -L 15678:127.0.0.1:5678 <server>`, then `http://localhost:15678`),
create the owner account and six credentials:

- **Postgres:** host `postgres`, database `hotel`, user `hotel_app`, SSL disabled
- **Header Auth:** name `X-Elmblick-Key`, value from `openssl rand -hex 32`
- **Header Auth** for the website: also named `X-Elmblick-Key`, with its own
  value, the one Django sends (step 7)
- **SMTP:** for Gmail host `smtp.gmail.com`, port `465`, SSL on, and an app
  password instead of the account password
- **Crypto:** the secret of the ElevenLabs post-call webhook as Hmac Secret
- **Header Auth** for ElevenLabs: name `xi-api-key`, value an API key from
  ElevenLabs that may only use the Agents, with a credit limit

Import the ten workflows from `n8n/`, assign the credentials (the website
workflow gets the second Header Auth, the node "Call the guest" the one for
ElevenLabs), set the sender and the team address in
the six Send Email nodes (`nina@example.com`,
`team@example.com` in the exports) and publish them. `elmblick_weckanruf.json`
runs every minute and calls real phones: publish it last, after step 5. Its node
"Prepare call" needs the ID of the wake-up agent and of the phone number, both
from ElevenLabs. In the settings of the call workflow and the three wake-up call
workflows, do not save successful production executions, because they contain
names or phone numbers that the database keeps for a shorter time or not at all.
Everything else n8n deletes after 14 days, its default.

### 4. ElevenLabs

Create an agent, paste `agent/system_prompt.md` as the system prompt and add
`agent/knowledge_base.md` to the knowledge base. Set the timezone to
`Europe/Berlin`, otherwise the agent does not know today's date. Create the
webhook tools from the five `agent/tool_*.json` files and store the key as a
secret header.
Enable the system tool `end_call`. Changes reach the phone only after
**Publish**; the browser preview uses the draft.

The four tools of the reception use forced pre-tool speech, so Nina says a short sentence such
as "one moment, I'll check" before a tool call instead of going silent. A tool
call sound was tested and left off: it only plays while the webhook runs, which
takes less than a second here, and not while the LLM prepares the call or reads
the result.

So that a cough or a short "mhm" does not cut Nina off, the conversation
settings ignore short interjections, filter background speech and leave the
turn eagerness at normal.

The first message greets the caller on behalf of the hotel, introduces Nina
as the AI assistant of the reception and says that the call is recorded. What
is kept is the transcript as text, never the audio (see [Security](../README.md#security)).

Limits used in this project: maximum call duration 480 seconds, end the call
after 30 seconds of silence, and a monthly spending cap in the ElevenLabs
billing settings. In the agent's call limits: 30 calls a day, two at the same
time, bursting off and a queue with a maximum wait of 60 seconds.

Privacy settings in the agent's Advanced tab: audio saving off and data
retention 30 days. In the Analysis tab, add the three criteria for the reception from
`agent/evaluation_criteria.md`.

**The wake-up agent.** A second agent makes the wake-up calls. Duplicating the
first one keeps the voice, the timezone, the privacy settings and the
guardrails; then change this:

- **System prompt:** `agent/wake_up_prompt.md`, without the knowledge base
- **First message:** `{{gruss}}, hier ist Nina, die KI-Assistentin vom Hotel
  Elmblick. Es ist {{uhrzeit}}, das ist Ihr Weckruf.` It cannot be interrupted;
  n8n fills in the greeting and the time in words
- **Model:** Haiku 5.5 with the temperature left at its default of 1. With 0,
  the first real call was answered by the backup model instead
- **Tools:** `weckruf_ergebnis`, `end_call` and `voicemail_detection` without a
  message. The four tools of the reception are removed
- **Limits:** maximum call duration 120 seconds, end the call after 20 seconds
  of silence
- **Evaluation:** only the criterion `weckruf_richtig_beendet`

A tool that exists in the workspace does nothing until it is attached to the
agent. After publishing, check in the transcript of a test call that
`weckruf_ergebnis` was called; without it Nina rings again after five minutes.

For the evaluation, add a post-call webhook in the workspace-wide Agents
settings of ElevenLabs (it applies to every agent in the workspace): URL `https://n8n.example.com/webhook/anruf-ende`, HMAC
authentication, only the transcript event, audio off and "exclude transcript"
on. Store the secret shown on creation in the Crypto credential.

### 5. Phone number

At Telnyx, create an FQDN SIP connection to `sip.rtc.elevenlabs.io`, port
`5060`, transport **TCP**, destination number format **+E.164**, and assign the
number to it. In ElevenLabs, import the number from SIP trunk in exactly the
same format (`+49…`), media encryption disabled, no authentication, and assign
the agent of the reception.

**Outgoing calls,** for the wake-up calls:

1. At Telnyx, create an outbound voice profile that allows only the countries you
   need (the default also allows the USA and Canada), with two channels, a maximum
   rate per minute, a daily spending limit and recording off. Assign it to the SIP
   connection, set its localization to Germany and create credentials (user
   name and password) for outbound calls
2. In ElevenLabs, open the phone number and fill in the outbound part only:
   address `sip.telnyx.com`, transport TCP, media encryption disabled and these
   credentials. The authentication for inbound calls stays empty, otherwise
   nobody reaches Nina any more
3. Place a test call from the wake-up agent in ElevenLabs to your own phone,
   and only then publish the workflow of step 3

### 6. Team area and website on your machine

For development the team area and the website need no server. `dev/compose.yaml` starts a
local PostgreSQL that applies every migration from `sql/` on first start, with
the password `lokal` for every role, and `dev/sample_requests.sql` adds a few
invented requests, wake-up calls and calls.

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
npm run dev                       # website on http://localhost:5173, team area under /team
```

In PowerShell, `<` does not work, so pipe the sample data instead:
`Get-Content dev/sample_requests.sql | docker compose -f dev/compose.yaml exec -T postgres psql -U n8n -d hotel`.

Vite passes `/api/` on to Django, so the browser talks to one address as it
will in production. A migration added later does not run on an existing local
database by itself: `docker compose -f dev/compose.yaml down -v` resets it, and
the next start applies every migration again. The tests run with `python -m pytest` in `api/` and
`npm test` in `web/`.

### 7. Team area on the server

The API is a third service in `server/compose.yaml` and is built from a clone
of this repository in `/opt/voice-agent/repo`. Run `sql/010`, `sql/011` and
`sql/013` as in step 2, they ask for the passwords of `hotel_team`,
`team_django` and `hotel_web`. Then add the five values for the API and its
profile to `.env` without printing them:

```bash
cd /opt/voice-agent
git clone https://github.com/B-Blarr/Voice-Agent-Hotel.git repo
cp repo/server/compose.yaml compose.yaml
( umask 077; { echo "TEAM_SECRET_KEY=$(openssl rand -hex 32)"; \
  echo "TEAM_DB_PASSWORD=<password of team_django>"; \
  echo "HOTEL_DB_PASSWORD=<password of hotel_team>"; \
  echo "WEB_DB_PASSWORD=<password of hotel_web>"; \
  echo "WEBSITE_NOTIFY_KEY=<value of the website Header Auth>"; \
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

Nginx and the certificate are set up as in step 1, with
`server/nginx-elmblick.conf`. The
React app is built locally and copied over. For Sentry, `web/.env.production.local`
holds `VITE_SENTRY_DSN` with the DSN of the web project; Git ignores the file
and Vite reads it only for the production build.

```bash
cd web && npm run build
scp -r dist vps:/tmp/elmblick-dist
# on the server; --chmod because scp from Windows creates folders only the owner can open
rsync -a --delete --chmod=D755,F644 /tmp/elmblick-dist/ /var/www/elmblick/ && rm -r /tmp/elmblick-dist
```

From here on, every merge to `main` rolls out both parts, see step 8.

### 8. Continuous deployment

After a push to `main` and green checks, two jobs in `ci.yml` roll out the
team area. Each uses its own SSH key, and each key can do exactly one thing on
the server:

- **Deploy web** builds the React app and uploads it with rsync. Its key runs
  `rrsync`, which allows nothing but rsync into `/var/www/elmblick`.
- **Deploy API** sends the tested commit to `deploy/deploy.sh`, the forced
  command of its key. The script accepts only commits that are on `main` at
  GitHub and ahead of the deployed one. It moves the clone forward, replaces
  `compose.yaml`, rebuilds the API container, runs `migrate` and rebuilds the
  MCP server of step 9. It stops when a file from `sql/` has not been run on
  the server yet. Afterwards the job checks from outside that the API answers
  `403` and the MCP server `401`, both as JSON.

Docker needs root, and a runner cannot type a password. `deploy/sudoers`
allows exactly the four `docker compose` commands of the script without one,
word for word.

On Windows, create one key per job and press Enter twice for no passphrase:

```powershell
ssh-keygen -t ed25519 -C "github-actions voice-agent web" -f "$env:USERPROFILE\.ssh\voice-agent_web_deploy"
ssh-keygen -t ed25519 -C "github-actions voice-agent api" -f "$env:USERPROFILE\.ssh\voice-agent_api_deploy"
```

On the server, `~/.ssh/authorized_keys` gets one line per key: the options,
then the content of the matching `.pub` file.

```
command="/usr/bin/rrsync /var/www/elmblick",restrict ssh-ed25519 AAAA... github-actions voice-agent web
command="/opt/voice-agent/deploy.sh",restrict ssh-ed25519 AAAA... github-actions voice-agent api
```

Then install the script, the sudo rule and the list of SQL files that already
ran. The script and the rule are copies outside the clone, so a commit cannot
change what the key may do:

```bash
cd /opt/voice-agent
git -C repo fetch
git -C repo show origin/main:deploy/deploy.sh > /tmp/deploy.sh
install -m 700 /tmp/deploy.sh deploy.sh && rm /tmp/deploy.sh
git -C repo show origin/main:deploy/sudoers > /tmp/voice-agent-deploy
sudo visudo -cf /tmp/voice-agent-deploy
sudo install -m 440 -o root -g root /tmp/voice-agent-deploy /etc/sudoers.d/voice-agent-deploy
rm /tmp/voice-agent-deploy
git -C repo ls-files sql > sql_applied
```

On GitHub, under **Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `SSH_HOST`, `SSH_USER` | Address of the server and the user the keys belong to |
| `SSH_KNOWN_HOSTS` | The server's public host key line, from `ssh-keyscan -t ed25519 <host>` |
| `WEB_DEPLOY_KEY`, `API_DEPLOY_KEY` | The two private keys, complete with the BEGIN and END lines |
| `VITE_SENTRY_DSN` | DSN of the Sentry project for the React app (optional) |
| `SENTRY_AUTH_TOKEN` | Uploads the source maps to Sentry (optional) |

Under **Variables** on the same page, `VITE_PHONE_NUMBER` holds Nina's number
as it is written, for example `05352 123456`. The website shows it in the
footer with a button that calls Nina; without it, the footer says that the
number follows. It is a variable and not a secret, because it ends up on the
public website anyway, but it stays out of the repository.

As long as the variable `DEPLOY_MODE` is not `deploy`, both jobs only report
what they would do (`rsync --dry-run` and `deploy.sh check`). Read that log
once, then set the variable to `deploy` and re-run the jobs.

Three things stay manual:

- **A new SQL migration:** run it as in step 2 before the merge, then
  `echo sql/012_example.sql >> /opt/voice-agent/sql_applied` and re-run the job.
- **A new `deploy/deploy.sh` or `deploy/sudoers`:** install it as above. The
  script points out when the copy on the server is older.
- **Undoing a deploy:** the script never goes backwards, so revert the change
  on `main` and let it roll out again.

### 9. MCP server

The MCP server in `mcp_server/` runs on your computer, where Claude Desktop or
Claude Code starts it, and on the server, where claude.ai, Claude Desktop and
Claude Code reach it over HTTPS with a login and the assistant on my
portfolio with a token. It always reads as `hotel_mcp`: locally from the
database of step 6 or through an SSH tunnel, on the server over the Docker
network.

**Locally.** The local database of step 6 already has the role, with the password
`lokal` like every other. An older one needs `docker compose -f dev/compose.yaml
down -v` once. Set up the server and run its tests (PowerShell, from the
repository root):

```powershell
cd mcp_server
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env   # both passwords: lokal
python -m pytest
```

**Claude Desktop.** Add the server to `claude_desktop_config.json`, next to the
other top-level keys of the file. Depending on the installation it lies in
`%APPDATA%\Claude\` or in a folder below `%LOCALAPPDATA%\Claude-Data\`:

```json
"mcpServers": {
  "hotel-elmblick": {
    "command": "C:/path/to/Voice-Agent-Hotel/mcp_server/.venv/Scripts/python.exe",
    "args": ["C:/path/to/Voice-Agent-Hotel/mcp_server/server.py"],
    "env": { "MCP_ENV_FILE": "live.env" }
  }
}
```

Without the line `env` it reads the local database from `.env`. Quit Claude
Desktop completely after saving, the servers are started with the app.

**Claude Code.** One command adds the same server for every project:

```powershell
claude mcp add --env MCP_ENV_FILE=live.env --transport stdio --scope user hotel-elmblick -- "C:/path/to/Voice-Agent-Hotel/mcp_server/.venv/Scripts/python.exe" "C:/path/to/Voice-Agent-Hotel/mcp_server/server.py"
```

`claude mcp list` shows whether it connects, `/mcp` inside a session lists its
tools.

**The live data.** On the server, PostgreSQL is published on `127.0.0.1:15432`
only (`server/compose.yaml`). Run `sql/012_mcp_role.sql` there as in step 2
with a strong password, then add it to the list of step 8:

```bash
echo sql/012_mcp_role.sql >> /opt/voice-agent/sql_applied
```

On your computer, copy `live.env.example` to `live.env`, enter that password
and open the tunnel before asking Claude:

```powershell
ssh -N -L 15433:127.0.0.1:15432 vps
```

Port 15433 on your computer then leads to the database on the server. It is
not 15432, because the local database of step 6 already listens there. When
the tunnel is closed, the tools answer that the database cannot be reached.

**On the server.** `http_app.py` serves the same tools as Streamable HTTP
behind a bearer token, in the container `mcp` of `server/compose.yaml`. It
listens on `127.0.0.1:8004` and reaches PostgreSQL over the Docker network.
After `sql/012_mcp_role.sql` from above, add its password and a new token to
`.env` without printing them:

```bash
cd /opt/voice-agent
( umask 077; { echo "MCP_DB_PASSWORD=<password of hotel_mcp>"; \
  echo "MCP_API_TOKEN=$(openssl rand -hex 32)"; } >> .env )
```

The server refuses to start with a token shorter than 32 characters.
`MCP_ALLOWED_HOSTS` in `compose.yaml` holds the host name the server accepts;
change it to yours.

Install `deploy/deploy.sh` and `deploy/sudoers` again as in step 8, they
contain the line that rebuilds the container. Then add the block
`location = /mcp` from `server/nginx-elmblick.conf` to the site on the
server. **Do not copy the whole file over it:** certbot wrote the HTTPS part
into the file on the server, and a copy from the repository would delete it.
Back the file up, insert only the block into the `server` block with the
other `location` blocks, then test and reload:

```bash
sudo cp /etc/nginx/sites-available/elmblick ~/elmblick.bak
sudo nano /etc/nginx/sites-available/elmblick
sudo nginx -t && sudo systemctl reload nginx
```

The next deploy builds and starts the container, or by hand:
`sudo docker compose up -d --build mcp`. Then check it from outside. Without
the token it answers `401`, with the token it lists the four tools:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://elmblick.example.com/mcp
curl -s https://elmblick.example.com/mcp \
  -H "Authorization: Bearer $(grep '^MCP_API_TOKEN=' /opt/voice-agent/.env | cut -d= -f2)" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

The same token goes to the backend of my portfolio as `NINA_MCP_TOKEN`, see
[Coderr-Backend](https://github.com/B-Blarr/Coderr-Backend). It sends the token
through the MCP connector of the Claude API and offers Claude only
`call_statistics` and `check_availability`.

**Login with OAuth.** claude.ai, Claude Desktop and Claude Code connect to the
server with a login instead of the token. It needs a second database role, a
password hash and two more locations in Nginx. Do all of this before the
merge: `deploy.sh` stops as long as `sql/014_mcp_oauth.sql` is missing from
`sql_applied`, and the container does not start without the hash.

On your computer, choose a password of at least 12 characters, keep it in a
password manager and turn it into a hash. `passwords.py` needs nothing but
Python itself; it asks for the password twice without showing it and prints
one line for `.env`. Then copy the migration to the server:

```powershell
python mcp_server\passwords.py
scp sql/014_mcp_oauth.sql vps:~/014_mcp_oauth.sql
```

On the server, create a password for the role, run the migration as in step 2
and paste it twice at `\password`, then add the line from `passwords.py`.
`read` takes the line after the command, so the hash does not end up in the
shell history:

```bash
cd /opt/voice-agent
( umask 077; echo "MCP_AUTH_DB_PASSWORD=$(openssl rand -hex 24)" >> .env )
grep '^MCP_AUTH_DB_PASSWORD=' .env
sudo docker compose cp ~/014_mcp_oauth.sql postgres:/tmp/014_mcp_oauth.sql
sudo docker compose exec postgres psql -U n8n -d hotel -v ON_ERROR_STOP=1 -f /tmp/014_mcp_oauth.sql
echo sql/014_mcp_oauth.sql >> sql_applied
( umask 077; read -rp "Line: " l; echo "$l" >> .env )
```

At the end, psql lists the five tables of `mcp_auth`, each with
`hotel_mcp_auth=ard`: SELECT, INSERT and DELETE, no UPDATE.

In Nginx, the line `limit_req_zone` goes at the top of the site, outside the
`server` block, and the location with the OAuth addresses right after
`location = /mcp`, both from `server/nginx-elmblick.conf`. As before, never
copy the whole file over the one on the server. Edit a copy of the live file,
compare the two and only then replace it:

```bash
sudo cp /etc/nginx/sites-available/elmblick ~/elmblick.bak
cp ~/elmblick.bak ~/elmblick.new && nano ~/elmblick.new
diff /etc/nginx/sites-available/elmblick ~/elmblick.new
sudo cp ~/elmblick.new /etc/nginx/sites-available/elmblick
sudo nginx -t && sudo systemctl reload nginx
```

The server takes its public address from `MCP_PUBLIC_URL`, by default
`https://elmblick.benjaminblarr.de`; set it in `compose.yaml` for your own
host. After the deploy, the server describes its login, `/mcp` without a token
points to it, and the login page alone answers `400`:

```bash
curl -s https://elmblick.example.com/.well-known/oauth-authorization-server
curl -s -D - -o /dev/null -X POST https://elmblick.example.com/mcp
curl -s -o /dev/null -w '%{http_code}\n' https://elmblick.example.com/oauth/login
```

The second command shows `401` and a header `www-authenticate` with
`resource_metadata`, which leads Claude to the login.

**Connecting claude.ai and Claude Desktop.** In claude.ai, open Settings,
then Connectors, and add a custom connector with the address of `/mcp`.
claude.ai recognises OAuth and registers itself, so the fields for a client ID
stay empty. **Connect** opens the login page; it names the client that asks
and the host it returns to. Enter the password only if you have just started
the connection yourself. The connector then works in Claude Desktop as well.

**Connecting Claude Code.** Claude Code can take over the connectors of
claude.ai when it is signed in with the same account, but a new connector did
not show up there right away. Its own entry works straight away:

```powershell
claude mcp add --transport http --scope user hotel-elmblick-vps https://elmblick.example.com/mcp
```

`claude mcp list` then reports that it needs a login. In a session, `/mcp`
lists the server, and **Authenticate** opens the same login page in the
browser. When Claude Code came only with the Claude desktop app, `claude` is
not on the path; the program lies below `%LOCALAPPDATA%\Claude-Data\`, and
`& $claude` takes the place of `claude` in the commands above:

```powershell
$claude = (Get-ChildItem "$env:LOCALAPPDATA\Claude-Data\claude_*\claude-code\*\*\claude.exe" | Sort-Object LastWriteTime | Select-Object -Last 1).FullName
& $claude mcp list
```

Keep only one way to the server in Claude Code: the entry over stdio, your own
entry over HTTPS or the connector from claude.ai, or Claude sees every tool
twice. This removes the one over stdio:

```powershell
claude mcp remove hotel-elmblick --scope user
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

# wake-up call for tomorrow, twice: the second one is not stored again
D=$(TZ=Europe/Berlin date -d tomorrow +%F)
curl -s -X POST https://n8n.example.com/webhook/weckruf \
  -H "Content-Type: application/json" -H "X-Elmblick-Key: $KEY" \
  -d "{\"zimmer\":\"101\",\"nachname\":\"Test\",\"datum\":\"$D\",\"uhrzeit\":\"06:30\"}"
# {"ok":true,"gespeichert":true,"schon_notiert":false,"nina_ruft_an":false}, then "schon_notiert":true
# without a phone number the team makes the call; "telefon":"<your number>" lets Nina ring it
# a room that does not exist: {"ok":false,"gespeichert":false,"fehler":["zimmer_unbekannt"]}
```

---

## Evaluation queries

Every call ends up as one row in `anrufe`. The view `anruf_ergebnisse` adds
what the call led to, checked in this order: a booking request, a callback
request, a wake-up call, or information only. A call that Nina made herself is
always `weckanruf`. `EXISTS` instead of a join keeps it at one row
per call, even if a caller leaves two requests. The queries run as the
superuser (`psql -U n8n -d hotel`); `hotel_app` has no access to the view.

Calls per direction and channel (`sip_trunk` is the phone, `react_sdk` the browser test):

```sql
SELECT richtung,
       kanal,
       count(*)                  AS anrufe,
       round(avg(dauer_sek))     AS mittlere_dauer_sek,
       sum(kosten_credits)       AS credits,
       round(sum(kosten_usd), 2) AS usd
FROM anrufe
GROUP BY richtung, kanal;
```

Share of incoming phone calls that did not end in a callback request (a call with a
booking request and a callback request counts as a booking request):

```sql
SELECT count(*) AS anrufe,
       count(*) FILTER (WHERE ergebnis <> 'rueckruf') AS ohne_rueckruf,
       round(100.0 * count(*) FILTER (WHERE ergebnis <> 'rueckruf')
             / NULLIF(count(*), 0), 1) AS anteil_prozent
FROM anruf_ergebnisse
WHERE kanal = 'sip_trunk'
  AND ergebnis <> 'weckanruf';
```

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
│   ├── tool_verfuegbarkeit_pruefen.json # Webhook tool: free rooms and prices
│   ├── tool_weckruf_aufnehmen.json # Webhook tool: order a wake-up call
│   ├── tool_weckruf_ergebnis.json  # Webhook tool of the wake-up agent: is the guest awake?
│   └── wake_up_prompt.md           # Instructions of the second agent, which calls the guest (German)
├── api/                            # Django REST API for the team area and the website, one database role each
│   ├── auth_app/                   # Login, logout and the CSRF cookie for the React app
│   ├── core/                       # Settings, database router, URLs
│   ├── team_app/                   # Booking requests, callbacks, wake-up calls and calls, only the status can change
│   └── website_app/                # Public endpoints of the hotel website: rooms, prices, new requests
├── deploy/
│   ├── deploy.sh                   # Forced command of the API deploy key
│   └── sudoers                     # The four docker compose commands it may run as root
├── dev/                            # Local PostgreSQL with invented requests, wake-up calls and calls for development
├── docs/
│   ├── SETUP.md                    # This file
│   ├── architecture-light.svg      # Architecture diagram (light and dark)
│   ├── architecture-dark.svg
│   ├── architecture.archify.json   # Diagram source, built with archify
│   └── team-area-*.webp            # Screenshots of the team area with invented requests
├── mcp_server/                     # Read-only MCP server for claude.ai, Claude Desktop, Claude Code and the portfolio
│   ├── server.py                   # Tools call_statistics, list_calls, open_requests, check_availability
│   ├── http_app.py                 # The same tools over Streamable HTTP, behind OAuth or a bearer token
│   ├── oauth.py                    # OAuth provider: clients, codes and tokens as hashes in PostgreSQL
│   ├── login.py                    # The login page of the OAuth sign-in, with a lock after wrong passwords
│   ├── passwords.py                # scrypt hash of the login password, also as a small command line tool
│   ├── db.py                       # Connection as hotel_mcp, read-only
│   ├── Dockerfile                  # Container for the server, runs Uvicorn as a non-root user
│   └── tests/                      # Every tool through a real MCP client, the HTTP app and the OAuth login
├── n8n/
│   ├── elmblick_anruf_auswertung.json # Workflow export: post-call webhook → HMAC check → Insert → Respond
│   ├── elmblick_aufraeumen.json    # Workflow export: every night at 03:15 → alte_daten_loeschen()
│   ├── elmblick_buchungsanfrage.json # Workflow export: Webhook → Code check → If → Insert → Respond → Email
│   ├── elmblick_rueckrufbitte.json # Workflow export: Webhook → If → Postgres → Respond → Email
│   ├── elmblick_verfuegbarkeit.json # Workflow export: Webhook → Code check → If → verfuegbarkeit() → Respond
│   ├── elmblick_weckanruf.json     # Workflow export: every minute → hand over → due calls → ElevenLabs calls the guest
│   ├── elmblick_weckruf.json       # Workflow export: Webhook → Code check → If → Insert → Respond
│   ├── elmblick_weckruf_ergebnis.json # Workflow export: Webhook → awake: done, wrong person: hand over → Respond → Email
│   ├── elmblick_website_anfrage.json # Workflow export: request from the website (Django) → Email
│   └── elmblick_wochenbericht.json # Workflow export: every Monday at 07:40 → last 7 days → Email
├── server/
│   ├── compose.yaml                # n8n, PostgreSQL, the team area API and the MCP server, PostgreSQL also on 127.0.0.1:15432
│   ├── nginx-n8n.conf              # Only /webhook/ is public
│   ├── nginx-elmblick.conf         # React app, only /api/ goes to Django, /mcp and its login to the MCP server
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
│   ├── 011_team_database.sql       # Stage 5: Django's own database team, each role connects only to its database
│   ├── 012_mcp_role.sql            # Stage 7: role hotel_mcp, reads selected columns, no personal data
│   ├── 013_web_role.sql            # Stage 6: role hotel_web, reads rooms and prices, records requests it cannot read
│   ├── 014_mcp_oauth.sql           # Stage 8: role hotel_mcp_auth and the tables of the OAuth sign-in
│   ├── 015_wake_up_calls.sql       # Stage 3: wake-up calls, the view for the team, deleted 7 days after their time
│   ├── 016_wake_up_calls_by_nina.sql # Stage 3: phone number, attempts, limits and the functions for Nina's calls
│   └── 017_wake_up_call_handover.sql # Stage 3: hand over when Nina reaches the wrong person
├── tests/
│   ├── 01_availability.sql         # verfuegbarkeit() against the demo stays
│   ├── 02_double_booking.sql       # Overlapping stays are refused
│   ├── 03_privileges.sql           # What hotel_app may and may not do
│   ├── 04_call_results.sql         # Outcome per call in anruf_ergebnisse
│   ├── 05_retention.sql            # alte_daten_loeschen() keeps everything younger
│   ├── 06_team_role.sql            # What hotel_team may and may not do
│   ├── 07_team_database.sql        # Each role connects only to the database it needs
│   ├── 08_mcp_role.sql             # What hotel_mcp may read and that it sees no personal data
│   ├── 09_web_role.sql             # What hotel_web may do and that it cannot read a request
│   ├── 10_mcp_oauth.sql            # hotel_mcp_auth reaches only its own schema and changes no row
│   ├── 11_wake_up_calls.sql        # What wake-up calls are refused and who may see and change them
│   └── 12_wake_up_calls_by_nina.sql # Allowed numbers, limits, attempts and handover of Nina's calls
└── web/                            # Team area and hotel website: React app with TypeScript, Vite and Tailwind CSS
    └── src/
        ├── components/             # Team area: lists and cards, with tests next to them
        ├── utils/                  # Formatting of dates, guests and status, with tests
        └── website/                # Hotel website: pages, search and request form, with tests
```

---

## German names

Table and field names are German because the hotel team works with the data:

| German | English |
| --- | --- |
| `verfuegbarkeit_pruefen` | check availability |
| `buchungsanfrage_aufnehmen` | record a booking request |
| `rueckruf_aufnehmen` | record a callback request |
| `weckruf_aufnehmen` | record a wake-up call |
| `weckruf_ergebnis` / `geweckt` | result of the wake-up call / awake |
| `weckrufe_faellig` / `weckrufe_ans_team` | due wake-up calls / wake-up calls handed to the team |
| `weckruf_erledigt` / `weckruf_ans_team` | close a wake-up call / hand one to the team |
| `nina_ruft_an` / `versuche` | Nina makes the call / attempts |
| `weckruf` / `weckanruf` | outcome of a call: wake-up call ordered / made by Nina |
| `richtung` (`eingehend` / `ausgehend`) | direction (incoming / outgoing) |
| `buchungsanfragen` | booking requests |
| `rueckrufe` | callbacks |
| `weckrufe` / `weckzeit` | wake-up calls / time of the call |
| `zimmer` / `nachname` | room / last name |
| `schon_notiert` | already recorded |
| `anrufe` | calls |
| `telefon` | phone |
| `anliegen` | request |
| `erreichbar` | when to reach the caller |
| `gespeichert` | saved |
| `fehlt` | missing |
| `anreise` / `abreise` | arrival / departure |
| `erwachsene` | adults |
| `belegungen` | stays (occupancy) |
| `kanal` | channel |
| `anruf_ergebnisse` / `ergebnis` | call outcomes / outcome |
| `offen` / `bestaetigt` / `abgelehnt` | open / confirmed / declined (booking requests) |
| `offen` / `erledigt` / `nicht_erreicht` | open / done / not reached (callbacks) |
| `offen` / `erledigt` / `storniert` | open / done / cancelled (wake-up calls) |
