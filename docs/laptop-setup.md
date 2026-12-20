# Run it on your laptop (about 30 minutes)

Checked against OpenClaw 2026.12.16. In the cloud the skill installed and showed as **Ready**, and `openclaw skills lint` found no problems in it. What has not been tried yet is a live chat, because that needs a model key and a Telegram bot.

## What you need

- **Node.js 24.16 or newer** (OpenClaw refuses older versions). Check with `node -v`. If you see a Node.js security patch level warning, upgrade to Node.js 24.24.0 or newer.
- **A model:** your Claude Code or Codex login, or an API key from a personal account (not a work key; the post has to disclose the provider).
- **A Telegram bot token** from @BotFather (`/newbot`, about two minutes).
- **Optional, for voice notes:** OpenClaw transcribes voice notes on its own if your model provider has audio, or if `whisper` is installed. Otherwise add an audio entry under `tools.media.models`.
- **For the demo video:** a second Telegram account (a friend or family member) if you want to show the family mode.

## Steps

1. Install OpenClaw and run onboarding (pick Quick start, and say yes to running it in the background):

   ```bash
   npx openclaw@latest
   ```

   You can also install it globally with `npm i -g openclaw@latest` instead of using `npx`.

   After installation, run this for device-code sign-in with your personal ChatGPT/Codex account. Never use a work account.

   ```powershell
   openclaw onboard --auth-choice openai
   ```

2. Connect Telegram, then send your bot any message and approve the pairing code it gives you:

   ```bash
   openclaw channels add --channel telegram --token <your-bot-token>
   openclaw channels status --probe
   openclaw pairing list telegram
   openclaw pairing approve telegram <CODE>
   ```

3. Get the project folder onto the laptop (copy it, or clone it once there's a repo), then install the skill:

   ```bash
   cd openclaw-where-did-i-put-it
   npm test                       # should say: pass 20
   openclaw skills install ./skills/where-did-i-put-it
   openclaw skills info where-did-i-put-it   # should say: Ready
   ```

4. Keep the data inside the OpenClaw workspace. This lets the bot send photos back even with strict file settings, and it means a sandbox (OpenShell) can be added later without moving anything. Add this to `~/.openclaw/openclaw.json` under `skills`:

   ```json5
   skills: {
     entries: {
       "where-did-i-put-it": {
         env: { WDIP_HOME: "~/.openclaw/workspace/where-did-i-put-it-data" },
       },
     },
   },
   ```

   **Windows note:** In testing with OpenClaw 2026.12.16 (Codex agent harness), the `skills.entries` env setting didn't reach the agent's shell, so the skill silently saved to the default folder `~/.where-did-i-put-it`.
   Using an absolute path in the config and setting the same `WDIP_HOME` value for your Windows user worked. In PowerShell, replace `<you>` with your user folder name.

   ```powershell
   openclaw config set skills.entries.where-did-i-put-it.env.WDIP_HOME "C:\Users\<you>\.openclaw\workspace\where-did-i-put-it-data"
   [Environment]::SetEnvironmentVariable('WDIP_HOME', "$HOME\.openclaw\workspace\where-did-i-put-it-data", 'User')
   ```

   Then run `openclaw gateway restart`. Save something through the bot and run `node skills/where-did-i-put-it/scripts/wdip.mjs find <word>` from the repo folder with `WDIP_HOME` set to the workspace data folder. If the item doesn't show up, look in `~/.where-did-i-put-it`.

5. Add the daily reminder for lent items (10 AM India time). Replace the chat ID with yours: message the bot while `openclaw logs --follow` is running and read `chat.id`.

   **Windows PowerShell** (keep each backtick at the very end of its line)

   ```powershell
   openclaw cron add `
     --cron "0 10 * * *" --tz Asia/Kolkata `
     --session isolated --name "Lent items check" `
     --message "Use the where-did-i-put-it skill: run its due --mark command. For each overdue item write one friendly reminder line. If nothing is overdue, reply NO_REPLY." `
     --announce --channel telegram --to "<your-chat-id>"
   ```

   **Bash / macOS**

   ```bash
   openclaw cron add \
     --cron "0 10 * * *" --tz Asia/Kolkata \
     --session isolated --name "Lent items check" \
     --message "Use the where-did-i-put-it skill: run its due --mark command. For each overdue item write one friendly reminder line. If nothing is overdue, reply NO_REPLY." \
     --announce --channel telegram --to "<your-chat-id>"
   ```

6. Try it in Telegram:
   - "My passport is in the blue file, top shelf of the bedroom cupboard" (then send a photo with the caption "passport is here")
   - "Where's my passport?" (it should answer and send the photo back)
   - "Lent my drill to Ravi" and "Who has my drill?"
   - A voice note: "spare key is under the plant pot by the door"

7. Optional, for the family part of the video: add the bot to a Telegram group. Allow the group under `channels.telegram.groups` with `requireMention: true` (its ID shows in `openclaw logs --follow`), then people ask with a mention: "@yourbot where's the spare key?". Everyone shares the same memory.

8. Open the gallery for the video. Run the command for your shell, then visit http://127.0.0.1:4747.

   **Windows PowerShell**

   ```powershell
   $env:WDIP_HOME="$HOME\.openclaw\workspace\where-did-i-put-it-data"; npm run serve
   ```

   **Bash / macOS**

   ```bash
   WDIP_HOME=~/.openclaw/workspace/where-did-i-put-it-data npm run serve
   ```

## Things to tell me if they go wrong

- If the bot answers but never runs the command, send me the reply text.
- If a photo save fails, send me the `message` it returns (the path OpenClaw passed may differ from what the skill expects).
- `openclaw logs --follow` shows what the agent ran.
