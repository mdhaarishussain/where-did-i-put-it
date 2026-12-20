---
title: I told my OpenClaw where I keep my passport. Three weeks later, it remembered and I didn't.
tags: openclawchallenge, devchallenge, ai, productivity
---

*This is a submission for the OpenClaw Challenge Round 2: All I Want for Clawmas.* <!-- check the exact line the template asks for -->

## What I Built

**Where Did I Put It?** Tell your assistant where you put something. Ask later, and it tells you, with the photo.

It's for anyone who has turned the house upside down looking for a passport, a spare key or a charger, and for families where one person always knows where everything is (until they're away).

## How it works

- You message your OpenClaw bot on Telegram: a text, a voice note, or a photo with a caption.
- OpenClaw transcribes voice notes and passes photos to a small skill, `where-did-i-put-it`, which saves the item, the place and a private copy of the photo.
- Later you ask "where's my passport?" in any wording. The skill finds the best match and the bot replies with the place and sends the photo back.
- "Lent my drill to Ravi" starts a clock. A daily OpenClaw cron job reminds you once it's overdue.
- A family can share one bot, and each save records who said it.

OpenClaw does the parts that make this work in everyday life: the chat channel, voice transcription, photo handling, the agent that turns "uh, where did I leave the gifts?" into a search, and the scheduled reminders. The skill is a few hundred lines of plain Node with no dependencies.

### Private by design

Where you keep your valuables is sensitive. Everything stays in one folder on your own computer. Photos are stored with their EXIF data removed, so a photo of a locker doesn't carry your home's GPS location. The skill makes no network calls, and the gallery page only opens on your own machine.

## Demo

<!-- video embed -->

## Track

All I Want for Clawmas: losing things is the most universal everyday headache I know. Saving takes one message, asking takes one message, and nothing to install for anyone else in the family.

## Setup

<!-- repo link once it's public -->

```bash
npm test
openclaw skills install ./skills/where-did-i-put-it
```

Full steps in `docs/laptop-setup.md`.

## Disclosures

- Model provider: <!-- fill in -->
- Third-party code: none. Node's built-in SQLite only.
- Pre-existing work: none, built for this challenge.
- Paid services: none required beyond your model provider.
- Built with help from an AI coding assistant.
