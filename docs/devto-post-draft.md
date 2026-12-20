---
title: "I told my OpenClaw where I keep my passport. Three weeks later, it remembered and I didn't."
published: false
tags: openclawchallenge, devchallenge, ai, opensource
cover_image: <!-- docs/screenshots/gallery.png or a frame from the video -->
---

<!-- DRAFT. Check the official submission template on the challenge page before posting and keep its exact headings. -->

*This is a submission for the [OpenClaw Challenge Round 2](https://dev.to/challenges/openclaw-2026-12-16): All I Want for Clawmas.*

## What it does

**Where Did I Put It?** Tell your assistant where you put something. Ask later, and it tells you, with the photo.

The night before a flight, the passport is "somewhere safe". The spare key is "with the other keys". The kids' presents are hidden so well that on Christmas Eve nobody can find them. In my house one person remembers where everything is, until they're away.

So I gave that job to my OpenClaw. I tell it where I put things, by text, voice note or photo, in the Telegram chat I already use. When I ask, it answers in seconds and sends back the photo I took. It also remembers what I've lent out and nudges me when it's been too long.

Who it helps: anyone who loses things (everyone), families who share one memory, and people who look after elderly parents' documents and medicines.

## How it works

1. I message my OpenClaw bot: 🎤 *"Passport is in the blue file, top shelf of the bedroom cupboard"*, plus a photo.
2. OpenClaw transcribes the voice note and hands the agent the photo as a local file.
3. The agent follows the `where-did-i-put-it` skill and runs its small CLI, which saves the item, the place, who said it and a private copy of the photo.
4. Later I ask *"where's my passport??"* in any wording. The skill finds the match (typos and everyday synonyms included) and the bot replies with the place and the photo.
5. *"Lent my drill to Ravi"* starts a clock. A daily OpenClaw cron job checks for overdue items and stays silent when there are none.

Also: *"what's in the loft?"*, *"undo that"*, *"call it the spare key"*, a family group sharing one memory, and a read-only gallery page of everything saved.

**Where OpenClaw fits:** it is what makes this usable by a normal person. The chat channel, voice transcription, photo handling, the agent that turns a messy question into a lookup, and scheduled reminders are all OpenClaw. The skill itself is plain Node.js with zero dependencies, using Node's built-in SQLite.

### Private by design

Where you keep your valuables is sensitive, so:

- Everything stays in one folder on your own computer. No cloud, no account.
- Photos are stored with their EXIF data removed, so a picture of a locker doesn't carry your home's GPS location.
- The skill makes no network calls. The gallery only answers on 127.0.0.1, is read-only and sends a strict Content Security Policy.
- Commands that change something only act on an item whose own name matches, and ask when two could match. While testing I caught it lending my kids' presents to a friend because the presents' notes mentioned "books". Now it can't.

**Try it:** clone the repo, `npm test`, `npm run demo` for a scripted chat in the terminal, or `npm run seed && npm run gallery:demo` for the gallery with a made-up household. With OpenClaw: `openclaw skills install ./skills/where-did-i-put-it`.

## Demo

<!-- Embed the video here (YouTube or MP4). Mock data only. -->

## Track

**All I Want for Clawmas.** Losing things is the most universal everyday headache I know. It saves the ten minutes of turning the house upside down, and adoption costs nothing: saving is one message, asking is one message, and the rest of the family just joins a group.

## Setup

- Repo: <!-- github link once public -->
- Requirements: Node 22.13+ for the skill (OpenClaw itself needs 24.16+), an OpenClaw install with any model provider, a Telegram bot token.
- Steps: `docs/laptop-setup.md` in the repo (install the skill, connect Telegram, set the data folder, add the daily reminder).
- Test without a chat app: `npm test` (20 tests) and `npm run demo`.

## Agent session

<!-- Optional: upload a transcript of a real session, with mock items only. -->

## Disclosures

- **Model provider:** <!-- the provider you used -->
- **Third-party code:** none. No npm dependencies; Node's built-in SQLite.
- **Pre-existing work:** none. Built for this challenge in December 2026.
- **Paid services:** only your own model provider. Telegram and OpenClaw are free.
- **AI assistance:** built with help from an AI coding assistant.
- **Demo data:** a made-up household with illustrated photos. No real addresses or hiding places.
