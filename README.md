# Where Did I Put It?

Tell your assistant where you put something. Ask later, and it tells you, with the photo.

An [OpenClaw](https://github.com/openclaw/openclaw) skill for Telegram or WhatsApp. Built for the DEV OpenClaw Challenge Round 2 (All I Want for Clawmas).

```
You:  (voice note) Passport is in the blue file, top shelf of the bedroom cupboard
Elf:  Got it: passport, blue file, top shelf of the bedroom cupboard.
...three weeks later...
You:  Where's my passport?
Elf:  In the blue file, top shelf of the bedroom cupboard. Here is the photo.
```

## What it does

- **Save** from a text, a voice note (OpenClaw transcribes it) or a photo with a caption.
- **Ask** in everyday words: "where did I keep the spare keys?", "where are the gifts?". Small typos and common synonyms still match.
- **Moves** keep a history, so "it used to be in the office drawer" is one command away.
- **Lending:** "lent my drill to Ravi" starts a 14-day clock; a daily job reminds you once a day after that until it's back.
- **Whole household:** a family chat shares one memory, and each save records who said it.
- **Gallery:** `wdip serve` opens a read-only page of everything saved, on this computer only.

## Private by design

Where you keep your passport, spare key or jewellery is sensitive. So:

- Everything lives in one folder on your own computer (`~/.where-did-i-put-it`, or `WDIP_HOME`). No cloud, no account.
- Photos are copied into that folder with their EXIF data removed, so a photo of the locker doesn't carry your home's GPS location.
- The skill makes no network calls. The gallery listens on 127.0.0.1 only and is read-only.
- Photo filenames are content hashes, and the gallery serves only names of that exact shape, so it can't be tricked into reading other files.

## Try it without a chat app

Needs Node 22.13 or newer; tested on 22 and 24 (OpenClaw itself needs Node 24.16+). No npm install: it uses Node's built-in SQLite.

```bash
npm test        # 9 tests
npm run demo    # a scripted conversation, printed in the terminal
WDIP_HOME=demo/.data npm run serve   # gallery at http://127.0.0.1:4747
```

## Use it with OpenClaw

```bash
openclaw skills install ./skills/where-did-i-put-it
openclaw skills info where-did-i-put-it   # Ready
```

Full steps, including Telegram, the data folder and the daily reminder job, are in [docs/laptop-setup.md](docs/laptop-setup.md). Checked with OpenClaw 2026.12.16: the skill installs, shows as Ready, and passes `openclaw skills lint`.

## Layout

```
skills/where-did-i-put-it/
  SKILL.md            instructions the agent follows
  scripts/wdip.mjs    the command the agent runs (JSON out)
  scripts/store.mjs   SQLite store, moves, lends
  scripts/search.mjs  matching for "where's my ...?"
  scripts/exif.mjs    removes photo metadata
  scripts/serve.mjs   read-only gallery
test/                 node:test suite
demo/chat-demo.mjs    scripted conversation
```

## More docs

- [docs/laptop-setup.md](docs/laptop-setup.md): run it with OpenClaw and Telegram.
- [docs/demo-script.md](docs/demo-script.md): the 90-second video, shot by shot.
- [docs/openshell-later.md](docs/openshell-later.md): how to add an NVIDIA OpenShell sandbox later.
- [docs/devto-post-draft.md](docs/devto-post-draft.md): draft of the challenge post.

## Not yet tried

A live chat with a model and a Telegram bot. That's the first step in docs/laptop-setup.md.

## License

MIT
