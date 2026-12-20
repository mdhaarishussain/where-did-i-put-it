# Telegram handover

## 1. Current state

Haaris tested on his Windows laptop with OpenClaw 2026.12.16 and Node 24.24.0.
All 20 unit tests pass. The skill installs, shows **Ready** and lets the agent save and find items.
His local "Lent items check" job (daily at 10:00 Asia/Kolkata) is **disabled** with no delivery.

Still untested are the Telegram bot, pairing, replies, saving and returning photos,
voice notes, family groups, the reminder actually firing and the gallery with real data.
On Windows, `skills.entries` didn't pass `WDIP_HOME` to the agent shell. Use both settings below.
Each agent turn costs real model usage.

## 2. Rules

Use only your own personal accounts and keys. Never use Flora or other work credentials.
Keep the repo private. The bot token and model login belong in OpenClaw's local config
(`~/.openclaw`). Never put either in the repo, an issue, a commit or a chat.
If the token leaks, send `/revoke` to @BotFather.

## 3. Set up your own machine

Ask Haaris for private repo access and the clone URL. Replace angle-bracket placeholders before running commands.
Check for Node 24.24.0 or newer. The onboarding command uses OpenAI. You can choose another personal model login.

```bash
node -v
git clone <repo-url>
cd where-did-i-put-it
npm test                                  # expect pass 20
npm i -g openclaw@latest
openclaw onboard --auth-choice openai
openclaw skills install ./skills/where-did-i-put-it
openclaw skills info where-did-i-put-it   # expect Ready
```

Set the same workspace folder in OpenClaw and your user environment.
See [laptop setup, step 4](laptop-setup.md) for the Windows workaround.

**Windows PowerShell** — replace `<you>` with your user folder name.

```powershell
openclaw config set skills.entries.where-did-i-put-it.env.WDIP_HOME "C:\Users\<you>\.openclaw\workspace\where-did-i-put-it-data"
[Environment]::SetEnvironmentVariable('WDIP_HOME', "$HOME\.openclaw\workspace\where-did-i-put-it-data", 'User')
```

Open a fresh PowerShell window in the repo so it picks up the user setting.

**Bash** — set the config, then add `WDIP_HOME` to your user environment in your shell profile.
Use the same absolute path and open a fresh shell in the repo.

```bash
openclaw config set skills.entries.where-did-i-put-it.env.WDIP_HOME "$HOME/.openclaw/workspace/where-did-i-put-it-data"
```

In either shell, install and restart the gateway.

```bash
openclaw gateway install
openclaw gateway restart
```

## 4. Create the bot

In Telegram, send `/newbot` to @BotFather. Pick a name and a username ending in `bot`.
Copy the token when it appears and keep it private. For groups, you can review privacy with `/setprivacy`.

## 5. Connect and pair

```bash
openclaw channels add --channel telegram --token <token>
openclaw channels status --probe
```

Message your bot privately, then approve your own pairing code.

```bash
openclaw pairing list telegram
openclaw pairing approve telegram <CODE>
```

## 6. Set up the reminder

Run `openclaw logs --follow`, message the bot and read `chat.id` from the logs.
Run `openclaw cron list --all` to look for "Lent items check" on your machine.
If missing, create it with your chat ID using [laptop setup, step 5](laptop-setup.md).
You can create it disabled first. List jobs again to get the local job ID, then enable delivery and test it.

```bash
openclaw cron list --all
openclaw cron edit <id> --enable --announce --channel telegram --to <chat-id>
openclaw cron run <id>
```

## 7. Test checklist

- [ ] Send "My passport is in the blue file, top shelf of the bedroom cupboard" then a photo captioned "passport is here".
- [ ] Ask "Where's my passport?" Check for the right place and the same photo.
- [ ] Send "Lent my drill to Ravi" then "Who has my drill?" Expect Ravi.
- [ ] Send a voice note saying "spare key is under the plant pot by the door". Check the saved place.
- [ ] From the repo folder, with `WDIP_HOME` set to `~/.openclaw/workspace/where-did-i-put-it-data`, run `node skills/where-did-i-put-it/scripts/wdip.mjs find passport`. Confirm the new save is there and absent from `~/.where-did-i-put-it`.
- [ ] Check the reminder run in the logs. Expect a Telegram reminder for overdue items or silence (`NO_REPLY`) if none are overdue.
- [ ] Optional family test — allow the group in `channels.telegram.groups` with `requireMention: true`. Have someone else ask "@yourbot where's the spare key?"
- [ ] With `WDIP_HOME` still set, run `npm run serve` and open http://127.0.0.1:4747. Check the saved items and photo.

Report failures with the exact reply text and matching `openclaw logs --follow` lines. Redact secrets first.
