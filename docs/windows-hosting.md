# Run Four Banners on your Windows computer

This guide runs the **economy/city alpha**, not the complete war game. It includes timed construction/training/transfers, city deployments, friendly marching, an admin balance editor, and a separate mock combat sandbox. PostgreSQL saves real progress and sessions. Live battles, AI players/commanders, groups, kill progression, conquest, and season resolution are not implemented yet.

The two repositories must contain this implementation before cloning. Local work in an Amp thread is not automatically on GitHub. No Docker, paid domain, or cloud database is required.

## 1. Install the prerequisites once

Install these on Windows, then open a **new PowerShell** so it picks up PATH changes:

| Software | Version / source |
| --- | --- |
| Git | [Git for Windows](https://git-scm.com/downloads/win) |
| Java JDK | [Eclipse Temurin 25 LTS](https://adoptium.net/temurin/releases/?version=25); enable the installer options for PATH and JAVA_HOME |
| Node.js | [Node.js 24 LTS](https://nodejs.org/en/download); includes npm |
| PostgreSQL | [PostgreSQL for Windows](https://www.postgresql.org/download/windows/), version 15 or later; include command-line tools and SQL Shell |
| cloudflared | [Official downloads](https://developers.cloudflare.com/tunnel/downloads/), for the free internet address |

Maven is downloaded by the included Maven Wrapper; you do not need to install it separately. PowerShell 5.1 or later is sufficient. The first build needs internet access for dependencies.

For cloudflared, you can use:

```powershell
winget install --id Cloudflare.cloudflared --exact
```

During PostgreSQL installation, keep port **5432**, leave it local to this computer, and remember the administrator (`postgres`) password. Do not open PostgreSQL in your router or public firewall.

Check:

```powershell
git --version
java -version
javac -version
node --version
npm.cmd --version
cloudflared --version
```

Java and javac should report 25; Node should report 24 or a supported newer version. If Maven later reports an old Java version, correct `JAVA_HOME` and reopen PowerShell.

## 2. Clone both repositories to D:\

```powershell
git clone https://github.com/tmman-ops/web_game_ui.git D:\web_game_ui
git clone https://github.com/tmman-ops/web_game_server.git D:\web_game_server
```

Private repositories require your own GitHub access. Do not paste access tokens into commands or share them in chat. If you already cloned, update the existing checkouts rather than cloning over them; preserve your local changes.

## 3. Create the game database once

Open **SQL Shell (psql)** from the Windows Start menu. Accept the defaults for server (`localhost`), database (`postgres`), port (`5432`), and username (`postgres`). Enter the administrator password you chose during installation.

At the `postgres=#` prompt, run:

```sql
CREATE ROLE game LOGIN;
\password game
CREATE DATABASE four_banners OWNER game;
\q
```

`\password game` prompts twice for a **new password for the game database account**, without placing it in SQL history. Keep this password: the startup script will ask for it. It is different from the browser account you create in the game.

Do this only once. If the role/database already exists, do not drop it; use its existing credentials. The server automatically creates its tables with Flyway when it first connects. It never creates the database itself.

## 4. Build the game

In PowerShell:

```powershell
Set-Location D:\web_game_server
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-game.ps1
```

The script builds `D:\web_game_ui\dist` and `D:\web_game_server\target\web-game-server.jar`. Its execution-policy setting applies only to that child process; it does not change your machine's permanent policy. Review the scripts before running them.

Packaging skips database integration tests, which require a separate test database. See the server README to run them. Compilation failures stop the script instead of printing a false success.

## 5. Start locally, or start for internet access

### Local-only check

```powershell
Set-Location D:\web_game_server
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-game.ps1
```

Enter the **game database account's password** at the hidden prompt. Wait for `Started GameServerApplication` in the log. On **your Windows computer**, open **http://127.0.0.1:8080**. This loopback address is not usable by other players and is not the orb preview address.

### Free temporary internet address

Stop the local-only server with Ctrl+C if it is still running. In the first PowerShell window:

```powershell
Set-Location D:\web_game_server
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-game.ps1 -Public
```

Enter the game database password. `-Public` enables Secure session cookies. In a **second PowerShell window**, after the server has started:

```powershell
Set-Location D:\web_game_server
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-tunnel.ps1
```

Cloudflared prints an HTTPS address ending in **`trycloudflare.com`**. Open **that exact address**, create your game account, and share it with your testers. No domain purchase or Cloudflare account is required for a Quick Tunnel. Both the UI and API use this one address.

Keep both windows open and keep the computer awake. Ctrl+C in the tunnel window ends public access; Ctrl+C in the server window stops the game. PostgreSQL keeps accounts, resources, buildings, reserves, leaders, and sessions. A new tunnel gets a different address, so browser cookies for the previous address do not transfer: sign in again.

The URL is public; it is not an access-control secret. This is an early testing build with no password recovery, moderation, or production capacity guarantee. Start with a small trusted testing group and unique test passwords.

**Tunnel limitations:** [Cloudflare documents](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) no uptime guarantee, a limit of 200 in-flight requests, and no Server-Sent Events. This alpha uses HTTP polling, not SSE. This limit is not a supported-player count; 990 server-controlled AI players are a future target, not currently running.

### Standalone simulator on a separate port

The combat simulator can run without the Java server, PostgreSQL, or an account. In PowerShell:

```powershell
Set-Location D:\web_game_ui
npm.cmd ci
npm.cmd run build:simulator
npm.cmd run start:simulator
```

Open **http://127.0.0.1:4174** on your computer. The main game stays on port 8080, with its existing startup commands. To change only the simulator port, use `npm.cmd run start:simulator -- --port 4180`. An occupied port fails explicitly instead of silently choosing another port. Keep this window open; Ctrl+C stops only the simulator. Rebuild it after updating the UI code.

The simulator serves the independent static `dist-simulator` build, not the main game or its API. Each browser has its own temporary simulation; reloading clears it. This is not a shared multiplayer battle server.

For a **separate temporary internet URL**, leave the simulator running and open another PowerShell window:

```powershell
cloudflared tunnel --url http://127.0.0.1:4174
```

Copy the printed `trycloudflare.com` hostname. Stop only the simulator with Ctrl+C, allow that exact hostname, then restart it in its original window:

```powershell
$env:SIMULATOR_HOSTNAME = 'replace-with-the-printed-hostname.trycloudflare.com'
npm.cmd run start:simulator
```

Use the actual hostname without `https://` or a trailing slash. Keep the tunnel running during this restart and open its printed HTTPS URL. If you changed the simulator port, use that same port in both commands. A replacement tunnel gets a new hostname, so update this variable and restart the simulator. Host checking remains enabled; do not disable it globally. The temporary static preview is for testing, not production hosting, and has no login/access restrictions.

## 6. First things to try

1. Create an account and choose your country. The server assigns a starter city/land; there is no shared default login.
2. Explore cities and routes in **World**. Only the public city bonus is visible, not another player's productivity.
3. Open **My lands**, select an empty cell, and construct an Infantry barracks. Click an existing building to upgrade it.
4. Wait for construction, then open **Barracks** and train a small number of tier-1 infantry. Higher tiers require matching completed barracks levels. Soldiers enter the land's reserve when training completes.
5. Open **Leaders** and recruit a leader. The default cost is 800 money and the default cooldown is 30 minutes.
6. Establish a second land in another friendly city. From the original land, use **Supply another land** to send wood/iron/food so construction can begin. New lands do not generate free starter resources.
7. Switch between **English** and **繁體中文**. Sign out, sign back in, or restart the server and check that progress remains.
8. Click a city to open its illustrated interior. Choose **City outside** for the 20×20 deployment grid, or **My land** for land management. Neutral cities contain 10 regular armies plus 1 command army, each with five equal slots. In your city, form an army from reserves with an available leader. Select it, choose a cell, then move. Only connected friendly-city marches are enabled.
9. Open **Battle sandbox** to create armies with forms and press **Start**. Or use **Test this deployment in sandbox** in a city to copy its current positions. Pause, step, change playback speed, or queue reinforcements. Results never affect the live game; leaving/reloading discards the mock battle.

Prototype defaults: 3,000 starter money plus 500 money for the first UTC day. Every newly founded land starts with 500 each of wood/iron/food and a lumberyard, iron mine and farm. The home land also has a warehouse and market (4,000 storage per resource). Lands have 20 plots. Producer buildings and barracks reach level 10. Construction takes 60 seconds × target level. Training takes ceil(2 seconds × soldier count × tier factor / barracks level), with factors 1/2/2/4. Tiers 2–4 require research at a Technology academy on that land; tiers 3–4 also require level-10 barracks. Transfers take 60 seconds/route and cost 0.1 money/resource rounded up. Existing stockpiles and paid jobs are preserved. Worlds now have 150 cities; existing worlds receive 50 additional neutral cities once, without resetting existing cities or player data.

### Enable your admin account

First register an ordinary game account. After the updated Java server has applied its migrations, connect to **four_banners** in SQL Shell/pgAdmin as the database owner or administrator. Replace the example name with your account:

```sql
UPDATE game_user SET is_admin = TRUE WHERE lower(username) = lower('your_game_username');
```

Check that exactly one row changed. Sign out/in or reload the game, then open **Admin** in the navigation. There is no default admin password and normal players cannot grant themselves admin rights. Do not expose your database publicly.

Edit numeric fields and click **Publish revision**. Economy production/costs, building/training/transfer timings, friendly travel times, storage, recruitment, and leader profiles are editable. Publication validates values and checks for conflicting edits. Existing jobs/marches retain their paid costs and deadlines. Mock combat damage settings are in the sandbox, not global live battle configuration.

## 7. Configuration, updates, and backups

- To change database host/name/user, set `DB_URL` (JDBC URL) and `DB_USERNAME` in the PowerShell window before starting. The password prompt is used unless `DB_PASSWORD` is already set in that process. Never commit passwords.
- For nonstandard checkout locations, pass `-UiPath` to the build script (UI root) and start script (UI `dist` directory).
- Prefer the in-game **Admin** page for live balance edits. Values persist in PostgreSQL. An optional `GAME_BALANCE_PATH` JSON file is a startup override: a changed file settles players at old rates before applying new values; an unchanged file does not replace admin edits. If you used an older custom file, update it from the new `src\main\resources\balance-default.json`, including `rules`. Do not run two server instances against one game database.
- Update both checkouts, stop the server, back up the database, rebuild, then restart. Never delete PostgreSQL's data directory or run a database reset to perform an ordinary update.

For a database backup, use `pg_dump` from your PostgreSQL installation's `bin` directory (or add that directory to PATH). Stop the game briefly and run:

```powershell
New-Item -ItemType Directory -Force D:\game-backups | Out-Null
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
pg_dump -h 127.0.0.1 -U game -W -Fc -f "D:\game-backups\four-banners-$stamp.dump" four_banners
if ($LASTEXITCODE -ne 0) { throw 'Backup failed. Do not proceed with an update.' }
```

`-W` prompts for the database password. Store a backup copy on a different device. Backups include password hashes and active sessions; treat them as private. Restore into a **new empty database** first and verify it, rather than overwriting the live game. Scheduled Windows service startup and automatic backups are not configured by these scripts.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| `java`, `npm.cmd`, or `cloudflared` not found | Install the prerequisite, then open a new terminal |
| Unsupported Java release | Ensure both `java -version` and `JAVA_HOME` point to JDK 25 |
| Connection refused / authentication failed | PostgreSQL service running, database exists, correct `game` password; inspect `Get-Service *postgres*` |
| `/api/health` is UP but the homepage is missing | Build UI first; check the resolved `GAME_UI_PATH` points to `dist`, then restart |
| Port 8080 already in use | Stop the previous game, or pass the same alternate `-Port` to both start scripts |
| Login fails locally in public mode | Use the generated HTTPS address; Secure cookies are intended for HTTPS |
| Temporary address stops working | Both processes and the internet connection must remain active; restart the tunnel and use its newly printed URL |
| Quick Tunnel fails with existing Cloudflare configuration | Follow Cloudflare's Quick Tunnel troubleshooting; do not overwrite an existing named-tunnel configuration |
| Command rejected after session expiry | Sign in again; do not repeat clicks rapidly or assume a failed network response means the command did not run |

The app and database-backed tests are verified in a Linux orb. Windows-specific installer behaviour must still be checked on your computer; these instructions do not mean your computer has already been configured.
