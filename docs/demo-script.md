# Demo video script (75 to 90 seconds)

Screen: Telegram on the left (phone mirror or Telegram Desktop), terminal or gallery on the right when needed. Use mock items only, no real hiding places.

| Time | On screen | Voice-over or caption |
| --- | --- | --- |
| 0–5 s | Messy drawer, then the title card "Where Did I Put It?" | "We all lose things. My assistant doesn't." |
| 5–20 s | Voice note: "Passport is in the blue file, top shelf of the bedroom cupboard." Bot: "Got it: passport, blue file, top shelf of the bedroom cupboard." | "I just tell it, by voice or text." |
| 20–30 s | Photo of a shoebox with caption "kids' presents are behind the blankets in the loft". Bot confirms. | "A photo helps future me." |
| 30–38 s | "Lent my drill to Ravi." Bot: "Noted: Ravi has your drill." | "It tracks what I lend, too." |
| 38–40 s | Caption: "Three weeks later…" | |
| 40–52 s | "Where's my passport?" Bot answers and sends the photo. | "Ask in plain words. It answers in seconds." |
| 52–60 s | Caption "Christmas Eve". "Where did I hide the gifts??" Bot: "Behind the winter blankets in the loft." | |
| 60–68 s | The daily reminder arrives by itself: "It's been 16 days since Ravi borrowed your drill." | "It reminds me so I don't have to." |
| 68–80 s | Gallery page at 127.0.0.1, then the README's privacy list | "Everything stays on my own computer. Photos lose their GPS data. No cloud." |
| 80–90 s | One line: "OpenClaw + one skill. Repo link below." | |

## Recording tips

- Record the reminder by running the cron job once by hand instead of waiting a day (`openclaw cron list` shows the job id, then `openclaw cron run <job-id>`).
- For "three weeks later", save the items on one day and ask on another, or just cut. Don't fake timestamps in the data.
- Keep captions on screen, since many judges watch muted.
