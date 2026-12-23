# 🔑 Where Did I Put It?

**Tell your assistant where you put something. Ask later, and it tells you, with the photo.**

An [OpenClaw](https://github.com/openclaw/openclaw) skill for Telegram or WhatsApp. Built for the DEV OpenClaw Challenge Round 2 (All I Want for Clawmas).

![Demo: asking where the passport is and who has the drill. Real OpenClaw replies, made-up household.](docs/screenshots/demo.gif)

```
You:  🎤 "Passport is in the blue file, top shelf of the bedroom cupboard"   + 📷
Bot:  Got it: passport, blue file on the top shelf of the bedroom cupboard.

        …three weeks later…

You:  where's my passport??
Bot:  Blue file, top shelf of the bedroom cupboard.   📷 (sends the photo you took)
```

## Why

Everyone loses things. The passport the night before a flight. The spare key. The charger. The gifts you hid so well that you can't find them on Christmas Eve. In most families one person remembers where everything is, until they're away.

This turns the chat app you already use into that person.

## What it does

| You say | It does |
| --- | --- |
| "Kept the passport in the blue file in the bedroom cupboard" (text, voice note or photo) | Saves the item, the place, the photo and who said it |
| "Where's my passport?" / "where did I hide the gifts" | Answers with the place and sends the photo back. Typos and everyday synonyms still match |
| "What's in the loft?" | Lists everything kept there |
| "Moved it to the office drawer" | Updates it and keeps the history of where it's been |
| "Lent my drill to Ravi" | Tracks it and reminds you once it's been gone too long |
| "Undo that" / "call it the spare key" | Fixes mistakes without starting over |

**Family mode:** add the bot to a family group and everyone shares one memory. Each save records who said it.

**Gallery:** `npm run serve` opens a read-only page of everything saved, with photos, rooms, filters and each item's history, on your own computer only.

![Gallery page showing a made-up household](docs/screenshots/gallery.png)

## Private by design

Where you keep your passport, spare key or jewellery is about as sensitive as data gets. So:

- **Local only.** Everything lives in one folder on your own computer (`WDIP_HOME`). No cloud, no account, no telemetry.
- **No location leaks from JPEG and PNG.** Those photos are stored with EXIF and text metadata removed, so a photo of the locker doesn't carry your home's GPS coordinates. WebP, HEIC and GIF files are kept as sent.
- **No network.** The skill makes no network calls at all.
- **Locked-down gallery.** It listens on 127.0.0.1 only, is read-only, rejects requests addressed to any other host name (DNS rebinding), sends a strict Content Security Policy, and only serves photo files whose names match its own content-hash format.
- **Careful with changes.** Commands that change something only act on an item whose own name matches, never on a guess from notes, and they ask when two items could match. Forgetting an item needs an explicit confirmation, and `undo` reverses the last change.
- **Ready for a sandbox.** The data folder can live inside the OpenClaw workspace, so it should also work under an OpenShell sandbox. That hasn't been tested yet.

## How it works

```mermaid
flowchart LR
  A[You on Telegram\ntext · voice · photo] --> B[OpenClaw gateway]
  B -->|voice note -> transcript\nphoto -> local file| C[Agent + SKILL.md]
  C -->|exec| D[wdip CLI]
  D --> E[(SQLite + photos\non your computer)]
  F[Daily cron job] --> C
  C -->|reply + photo| A
  E --> G[Gallery\n127.0.0.1 only]
```

OpenClaw does what makes it feel effortless: the chat channel, voice transcription, photo handling, the agent that turns "uh, where did I leave the gifts?" into a lookup, and the daily reminder. The skill is plain Node.js with **zero dependencies** (it uses Node's built-in SQLite).

## Try it in 30 seconds (no chat app needed)

Needs Node 22.13 or newer.

```bash
npm test             # 21 tests
npm run demo         # a scripted conversation in your terminal
npm run seed         # a made-up household with photos, in demo/.data
npm run gallery:demo # open http://127.0.0.1:4747
```

## Use it with OpenClaw

```bash
openclaw skills install ./skills/where-did-i-put-it
openclaw skills info where-did-i-put-it   # → Ready
```

Then connect Telegram, point `WDIP_HOME` into your workspace and add the daily reminder: full steps in [docs/laptop-setup.md](docs/laptop-setup.md). Tested with OpenClaw 2026.12.16 (installs, shows Ready, passes `openclaw skills lint`) and 2026.12.18 (a full conversation and the reminder job, through its command line). A live Telegram chat hasn't been tried yet.

## Commands

The agent runs these; you never have to.

| Command | What it does |
| --- | --- |
| `save --item X --place Y [--photo P] [--alias A] [--note N] [--by NAME]` | Save, or record a move if X exists |
| `find "question"` | Best match with place, photo, who has it |
| `in "place"` | Everything kept in a place |
| `move`, `lend`, `returned`, `rename`, `alias` | Change things |
| `undo` | Reverse the last change |
| `due [--mark]` | Overdue lends, for the reminder job |
| `history`, `list`, `stats`, `export` | Look things up |
| `forget --item X --confirm` | Delete an item and its photos |
| `serve [--port 4747]` | Read-only gallery |

Every command prints one JSON object. Exit code 1 means a message for the person (`ok: false`), 2 means something broke.

## Project layout

```
skills/where-did-i-put-it/
  SKILL.md            what the agent follows
  scripts/wdip.mjs    the command the agent runs (JSON out)
  scripts/store.mjs   SQLite store: items, moves, lends, undo
  scripts/search.mjs  matching for "where's my …?" and "what's in …?"
  scripts/exif.mjs    removes photo metadata (JPEG, PNG)
  scripts/serve.mjs   read-only gallery
test/                 node:test suite
demo/                 scripted chat, demo household and illustrated photos
docs/                 setup guide and screenshots
```

## FAQ

**Does it work in Hindi, Bengali or other languages?** The agent understands them and the voice transcription can detect them; places are stored in the words you used. Matching is tuned for English item names, so the agent passes a short name.

**What if I move something and forget to tell it?** It tells you how long ago it was saved ("3 months ago"), so you know when to double-check. Then just tell it the new place.

**Can I back it up?** It's one folder. Copy it, or run `export` for a JSON copy.

## License

MIT. Demo photos are simple illustrations made for this project.
