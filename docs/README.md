# Docs

Everything written about NimitTech Assets, in four folders. Start with whichever
one matches what you are after.

| Folder | What is in it | Who it is for |
|---|---|---|
| [guide/](guide/) | The eighteen-chapter walkthrough of how the whole system works, in Hinglish, from the big picture down to the database and the known bottlenecks. | Anyone picking the codebase up. Read [guide/00-README.md](guide/00-README.md) first — it is the contents page. |
| [reference/](reference/) | Standalone notes that do not belong to a chapter: the system overview, the user and role lifecycle, how to deploy, and session notes. | Whoever needs one specific answer. |
| [handouts/](handouts/) | The finished PDFs — the ones that get printed, emailed or submitted. | People outside the team. |
| [handouts/src/](handouts/src/) | The HTML each of those PDFs was built from. Edit here, then re-render. | Whoever updates a handout. |
| [user-maual/](user-maual/) | The user manual, PDF and source together. | The staff who use the app. |
| [screenshots/](screenshots/) | The app screenshots the handouts use, one folder per handout. | Nothing reads these by hand. |

## The handouts

| PDF | What it covers |
|---|---|
| [user-maual/USER-MANUAL.pdf](user-maual/USER-MANUAL.pdf) | **The user manual.** How to sign in and how to do your job, one chapter per role, with a picture of every screen. Its source sits beside it as `USER-MANUAL.html`, and its screenshots are in [screenshots/manual-shots/](screenshots/manual-shots/). |
| [handouts/sop.pdf](handouts/sop.pdf) | The SOP: how the system works and how data flows, with screenshots and the performance numbers. |
| [handouts/overview.pdf](handouts/overview.pdf) | A short overview of the whole app. |
| [handouts/procurement.pdf](handouts/procurement.pdf) | The buying cycle end to end. |
| [handouts/work-orders.pdf](handouts/work-orders.pdf) | Repairs and work orders. |
| [handouts/maintenance.pdf](handouts/maintenance.pdf) | Preventive maintenance: schedules, the calendar, and how a service becomes a job. |
| [handouts/complaints.pdf](handouts/complaints.pdf) | How a complaint is raised and handled. |
| [handouts/manager-assets.pdf](handouts/manager-assets.pdf) | What a manager can see and do with their team's assets. |
| [handouts/permissions.pdf](handouts/permissions.pdf), [handouts/permissions-v2.pdf](handouts/permissions-v2.pdf) | Who is allowed to do what. v2 is the current one. |

## Rebuilding a handout

Each PDF is rendered from its HTML with headless Chrome, so the `@page` rules,
the page breaks and the embedded screenshots all come out as the browser lays
them out. Edit the HTML in `handouts/src/`, then re-render it over the PDF of
the same name.

Image paths inside `handouts/src/*.html` point back out at
`../../screenshots/<folder>/`, so a handout keeps working wherever it is opened
from.

## A note on the guide

The guide is written in Hinglish on purpose — it is the one the team actually
reads. The handouts are in plain English, because they go to people outside
the team.
