# Demo video script (about 90 seconds)

**Goal:** a judge understands it in the first 10 seconds and remembers it afterwards.
**Setup:** Telegram on the left (phone mirror or Telegram Desktop), the gallery on the right when needed. Use the demo household (`npm run seed`) or mock items only, never real hiding places. Keep captions on screen, since many judges watch muted.

| Time | On screen | Caption / voice-over |
| --- | --- | --- |
| 0–6 s | Someone tipping out a drawer, then the title card "Where Did I Put It?" | "We all lose things." |
| 6–18 s | 🎤 voice note: "Passport is in the blue file, top shelf of the bedroom cupboard", then the photo. Bot: "Got it: passport, blue file on the top shelf of the bedroom cupboard." | "So I just tell my assistant. By voice, text or photo." |
| 18–26 s | "Hid the kids' presents behind the winter blankets in the loft" + photo | "Even the secret stuff." |
| 26–32 s | "Lent my drill to Ravi." Bot: "Noted: Ravi has your drill." | "And what I lend out." |
| 32–34 s | Caption card: "3 weeks later…" | |
| 34–46 s | "where's my passport??" Bot answers and sends the photo back. | "Weeks later, I just ask." |
| 46–54 s | Caption "Christmas Eve 🎄". "where did I hide the gifts" Bot: "Behind the winter blankets in the loft." | |
| 54–60 s | "what's in the loft?" Bot lists the presents and the blankets. | "It knows what's where." |
| 60–66 s | The reminder arrives on its own: "It's been 18 days since Ravi borrowed your drill. Want to nudge him?" | "And it reminds me, so I don't have to." |
| 66–72 s | Family group: Ammi asks "where's the spare key?" and gets the answer Haaris saved | "The whole family shares one memory." |
| 72–84 s | Gallery page: stats, room chips, open the passport card to show its photo and history | "Everything stays on my own computer. Photos lose their GPS data. No cloud, no account." |
| 84–90 s | End card: "OpenClaw + one skill · zero dependencies · repo link below" | |

## Recording tips

- Fire the reminder by hand instead of waiting a day: `openclaw cron list` for the job id, then `openclaw cron run <job-id>`.
- For "3 weeks later", use the demo household (its items are dated weeks back) or just cut. Don't edit timestamps in the database.
- Record at 1080p, keep the Telegram font large, and trim pauses while the bot is typing.
- Upload to YouTube (unlisted is fine) or as an MP4 on the DEV post, plus a GIF of the first 20 seconds for the README.
