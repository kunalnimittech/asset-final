# Progress — what's done so far (one line each)

Dates come from the project's save history (git). ✅ = done.

**112 things done** between 27 Nov 2026 and 15 Dec 2026. Nothing was committed on 10 Dec, or between 12 and 14 Dec.

## 27 Nov 2026

1. ✅ 27 Nov 2026 — Made the project with two folders: `frontend` (the website) and `backend` (the server).
2. ✅ 27 Nov 2026 — Set up the website with React and Vite, and page-by-file routing.
3. ✅ 27 Nov 2026 — Set up the server with Express, plus a health check page and clean error messages.
4. ✅ 27 Nov 2026 — Connected the Postgres database through Prisma.
5. ✅ 27 Nov 2026 — Added login, sign up and log out with Better Auth.
6. ✅ 27 Nov 2026 — Added "Continue with Google / Microsoft / Zoho" buttons.
7. ✅ 27 Nov 2026 — Fixed the server build so it works on Vercel.
8. ✅ 27 Nov 2026 — Made the website send all server calls through itself, so login works in every browser.
9. ✅ 27 Nov 2026 — Deployed the website and the server as two projects on Vercel.
10. ✅ 27 Nov 2026 — Added roles (admin, employee, buyer, technician, stock person, vendor) and a menu per role.
11. ✅ 27 Nov 2026 — Added the Poppins font, the side menu, and a mobile-friendly header.

## 30 Nov 2026

12. ✅ 30 Nov 2026 — Built the request pages: pick products, set quantity, send, see status and timeline.
13. ✅ 30 Nov 2026 — Built the admin Setup page: add people, change role, pick manager, switch someone off.
14. ✅ 30 Nov 2026 — Made the site show up well on Google and WhatsApp, and installable like a phone app.
15. ✅ 30 Nov 2026 — Fixed the page height so nothing gets cut off on phones.
16. ✅ 30 Nov 2026 — Wrote the docs folder in simple Hinglish, plus two approval PDFs.
17. ✅ 30 Nov 2026 — Added Redis to make the app faster, using Docker on the laptop and Upstash online.
18. ✅ 30 Nov 2026 — Added Docker on the laptop for the database and Redis, plus test accounts for every role.
19. ✅ 30 Nov 2026 — Split items into hardware (laptops, phones) and software (licences with seats).
20. ✅ 30 Nov 2026 — Built the Assets page to see who has which laptop and who has which software seat.
21. ✅ 30 Nov 2026 — Built the full request flow: employee asks, admin picks manager, manager gives from stock or asks the stock person, stock person adds stock and gives it.
22. ✅ 30 Nov 2026 — Added a separate Manager role with a "To review" page.
23. ✅ 30 Nov 2026 — Added the Inventory page to show what's waiting for stock and how much is left.
24. ✅ 30 Nov 2026 — Gave every laptop a QR sticker, a Scan page and a full history of who had it.
25. ✅ 30 Nov 2026 — Added a page to print all QR stickers at once.
26. ✅ 30 Nov 2026 — Hid prices from everyone except admin, buyer and stock person.
27. ✅ 30 Nov 2026 — Saved logins in Redis and added a limit on wrong-password attempts.
28. ✅ 30 Nov 2026 — Added a database fix that removes an extra index.

## 01 Dec 2026

29. ✅ 01 Dec 2026 — Updated all the docs to match the app, and added flow diagrams plus a weak-spots list (files 15 and 16).
30. ✅ 01 Dec 2026 — Added page-by-page lists (20 rows per page) across the app so long lists load fast.
31. ✅ 01 Dec 2026 — Added grey "loading" placeholders (like YouTube) while a page's data arrives.
32. ✅ 01 Dec 2026 — Tuned the database connection for the online server so it stays stable under load.
33. ✅ 01 Dec 2026 — Added a "Given out" and "My team" view so managers see what they handed over and what their team holds.
34. ✅ 01 Dec 2026 — Improved colour contrast across the app for easier reading.

## 07 Dec 2026

35. ✅ 07 Dec 2026 — Built Complaints: an employee reports a hardware or software problem, sets priority, and attaches photos or videos.
36. ✅ 07 Dec 2026 — Photos and videos upload to ImageKit, filed by person and asset; only the link is saved in the database.
37. ✅ 07 Dec 2026 — Added an in-page camera to take a photo or record a short clip on the spot (no separate app needed).
38. ✅ 07 Dec 2026 — Set complaint visibility: admin sees all, a manager sees their team's and their own, everyone else only their own.
39. ✅ 07 Dec 2026 — Removed "work orders" from the employee side; employees use Complaints instead.
40. ✅ 07 Dec 2026 — Made a manager's own request go straight to the admin to review (no second manager needed).
41. ✅ 07 Dec 2026 — Added per-person permissions: an admin can give one person extra access or take some away, with an optional end date.
42. ✅ 07 Dec 2026 — Added a Permissions panel in Setup → Users, with a change log and safety rules (admins always keep full access).
43. ✅ 07 Dec 2026 — Made permission changes apply without signing out, and fixed the Permissions panel layout.
44. ✅ 07 Dec 2026 — Moved the session notes and the role life-cycle write-up into the docs folder.
45. ✅ 07 Dec 2026 — Ran load tests on the app and on tokribazaar.com, and wrote a report for the host's DevOps team.

## 08 Dec 2026

46. ✅ 08 Dec 2026 — Switching someone off now takes back everything they hold on its own: laptops go back to stock, software seats are freed, and the record of who had what stays.
47. ✅ 08 Dec 2026 — If the person switched off was a manager, the requests they were reviewing move up to their own manager, or to the admin if there is nobody above them.
48. ✅ 08 Dec 2026 — Switching someone back on gives back whatever came off them, as long as it is still in stock.
49. ✅ 08 Dec 2026 — Added a Technicians list, and a panel on each complaint to send it to one of them.
50. ✅ 08 Dec 2026 — Added the bell: you get told when a request moves, a complaint is raised, or something is waiting on you, with counts beside the menu.
51. ✅ 08 Dec 2026 — Opening a request or a complaint clears its own notification.
52. ✅ 08 Dec 2026 — Added a test-data loader that fills the laptop's database with realistic people, laptops and requests.
53. ✅ 08 Dec 2026 — You can be signed in with more than one account on the same device and switch between them from the account menu, without typing the password again.

## 09 Dec 2026

54. ✅ 09 Dec 2026 — Added a search box and a role filter to Setup → Users.
55. ✅ 09 Dec 2026 — Added a laptops-only option to the test-data loader.
56. ✅ 09 Dec 2026 — Built the in-app Guide: every part of the app explained in simple Hinglish, with flow diagrams drawn on the page.
57. ✅ 09 Dec 2026 — Built the Developer page: every server call the app makes, listed from the server's own description of itself.
58. ✅ 09 Dec 2026 — Made the Guide show each person only the topics that apply to their role.
59. ✅ 09 Dec 2026 — Redrew the flow diagrams so they line up properly and read better on small screens.
60. ✅ 09 Dec 2026 — Improved how the site shows up in Google, and simplified the sitemap.
61. ✅ 09 Dec 2026 — Renamed Technicians to "Repair contacts" and split them by kind: the brand's own service, authorised centres, and local shops.
62. ✅ 09 Dec 2026 — Added announcements: an admin can send a notice to everybody, and it arrives in the bell.
63. ✅ 09 Dec 2026 — Took the stock duties off the technician role.

## 11 Dec 2026

64. ✅ 11 Dec 2026 — Built Work orders: the job of actually fixing something, kept separate from the complaint that reported it, with its own number, status, cost and timeline.
65. ✅ 11 Dec 2026 — A technician now sees only the job handed to them — the problem and the photos — and not the complaint itself.
66. ✅ 11 Dec 2026 — A job can be sent four ways: someone in-house, the brand's service under warranty, an authorised centre, or a local shop.
67. ✅ 11 Dec 2026 — When a job is marked done, the complaint it came from moves to Resolved on its own and carries the repair note across.
68. ✅ 11 Dec 2026 — Added "Recent activity" to the dashboard: each person's own last few actions.
69. ✅ 11 Dec 2026 — Made the brand's service reachable after a job has already started, and showed whether the item is still under warranty before it is handed to anyone.
70. ✅ 11 Dec 2026 — Fixed five broken links in the data, found by a full check of the project: deleting a person who still had things on record, closing a complaint while someone was still fixing it, a manager being switched off leaving their people with no manager, licence history being deleted along with the person, and a wrong label that stopped one list from refreshing.
71. ✅ 11 Dec 2026 — Built My team as its own page in the menu: a manager sees everyone who reports to them, what each person holds and what is still open for them, with a page per person.
72. ✅ 11 Dec 2026 — A manager can now invite somebody to join their team, and the person accepts it themselves; only people who have no manager yet can be asked.
73. ✅ 11 Dec 2026 — Fixed three more edge cases found by a second check: a role change could leave an admin reporting to a manager, a switched-off manager left invitations hanging, and one column was named in a way that read as the wrong number.
74. ✅ 11 Dec 2026 — Put the two new database changes live on the online database.

## 15 Dec 2026

75. ✅ 15 Dec 2026 — Trimmed the old checklist so the list of what's done lives in one place only, not two.
76. ✅ 15 Dec 2026 — Added an Accountant: a new role that records what a repair cost, attaches the invoice and pays it once an admin has approved it.
77. ✅ 15 Dec 2026 — Built Bills: an outside repair contact sends their invoice, the accountant enters it line by line, and the whole thing is kept against the job and the asset.
78. ✅ 15 Dec 2026 — An admin can now hand a finished job to accounts from the work order itself, with a note about what charge to expect.
79. ✅ 15 Dec 2026 — An in-house job is refused a bill on purpose — our own people are on salary, so there is nothing to pay.
80. ✅ 15 Dec 2026 — A warranty job now opens with just the technician's travel charge already filled in, because the brand covers the parts and the labour.
81. ✅ 15 Dec 2026 — Every product now carries its HSN code and GST rate — 18% across laptops, monitors, phones, parts, headsets, software and repair work.
82. ✅ 15 Dec 2026 — The GST rate is stored as data, not written into the code, so a future government change is an edit rather than a new release.
83. ✅ 15 Dec 2026 — A bill line copies its rate in when it is written, so changing a rate next year can never move the total of a bill already paid.
84. ✅ 15 Dec 2026 — A repair contact now has a state and a GST number, which is what decides whether a bill carries CGST and SGST or IGST.
85. ✅ 15 Dec 2026 — A repair shop with no GST number can't be charged GST at all, and the system refuses to let anyone force it.
86. ✅ 15 Dec 2026 — Three new permissions an admin can hand to any one person: see bills, raise and pay bills, and approve bills.
87. ✅ 15 Dec 2026 — Approving a bill is kept away from the accountant on purpose, so nobody signs off their own paperwork.
88. ✅ 15 Dec 2026 — The invoice copy can be a PDF or a photo of the paper one, and the name of whoever filed it travels with the file.
89. ✅ 15 Dec 2026 — An asset's own page now shows every repair bill raised against it and what it has cost in total.
90. ✅ 15 Dec 2026 — An accountant being switched off now hands their unfinished bills back to accounts, instead of them going quiet.
91. ✅ 15 Dec 2026 — Wrote a 59-check test for the whole billing flow, run against a real signed-in server; it caught a bug where every bill was silently coming out with no GST.
92. ✅ 15 Dec 2026 — Added the bill endpoints to the Developer page and a plain-Hinglish Bills chapter to the in-app guide.
93. ✅ 15 Dec 2026 — Brought docs/OVERVIEW.md up to date: the accountant role, a "Who pays for it" section with the bill flow and the GST rules, and the new gaps it opened.
94. ✅ 15 Dec 2026 — Added a local-only sample-bills seed: three repair shops (same state, another state, unregistered), six jobs and one bill in every state, plus the accountant on the dev login page.
95. ✅ 15 Dec 2026 — Fixed the bill form's spacing: panels that stack fields had no gap, so the GST hint sat on top of the control above it.
96. ✅ 15 Dec 2026 — A bill can be printed: a one-page payment voucher with the company header, the GST split, the total in words and who signed it off.
97. ✅ 15 Dec 2026 — Ran the bills migration on the live database. Eight roles there now, the four bill tables, and an HSN code and GST rate on all 23 products.
98. ✅ 15 Dec 2026 — Bill form: the dropdowns now match the inputs beside them, and every dropdown in the app draws its own arrow so it lines up with the other icons in its column.
99. ✅ 15 Dec 2026 — The Save button rides under the top bar with the running total, instead of sitting below the fold.
100. ✅ 15 Dec 2026 — "Waiting to be billed" rows hang from the top, so a company name that wraps no longer knocks the row out of line.
101. ✅ 15 Dec 2026 — The login page was offering the accountant twice; now once. The file that lists the app's pages had also been blanked by Windows locking it mid-save, so that was rebuilt too.
102. ✅ 15 Dec 2026 — Read the whole project end to end — server, website and database — and wrote down what is wrong: six places where a record could quietly lose who it belonged to, and seven edge cases. Six of those were fixed the same day; the rest are written down and waiting on a decision.
103. ✅ 15 Dec 2026 — Deleting a person used to check ten kinds of work before refusing, and miss the rest. Bills they raised, bills they approved, invoice copies they filed, complaint photos, repair shops they added, licence seats they handed out and every line of history with their name on it were all invisible to that check — so the delete went through and left all of it pointing at nobody. It now counts everything and tells the admin exactly what it found.
104. ✅ 15 Dec 2026 — Handing bills over when somebody leaves no longer rubs out who raised them. Nothing in the app ever asked "did you raise this?", so clearing the name bought nothing and cost the record.
105. ✅ 15 Dec 2026 — Cancelling a job now looks at its bills: it refuses once one has been paid, and otherwise writes the cancellation on every open bill and tells accounts, who decide whether we are still paying.
106. ✅ 15 Dec 2026 — A job sent to accounts by mistake can be taken back off their list, with a note saying why. Once a bill has been raised against it, it can't — accounts cancel the bill first.
107. ✅ 15 Dec 2026 — Switching somebody off used to drop their unfinished jobs on the admin without telling anyone. Work orders and accounts both get a notice now.
108. ✅ 15 Dec 2026 — Database clashes used to come out as "Internal server error". Two people saving the same serial number, or the same email, is ordinary use — it now says which one is already taken.
109. ✅ 15 Dec 2026 — A switched-off account no longer collects notifications nobody will ever read, and the check costs a read from Redis rather than a database query per notification.
110. ✅ 15 Dec 2026 — Found a trap waiting in the Redis cache. The markers that say "this saved answer is out of date" were the only things in there with no expiry, so if Redis ever ran out of room and dropped one, the app would have gone back to serving answers from before the change. The markers are one-time tickets now, never reused, and a missing one makes the app read from the database instead of trusting what it has.
111. ✅ 15 Dec 2026 — With that safe, the laptop's Redis has a memory limit and drops its coldest entries instead of refusing to save — the same shape the live one should have. Signing in survives it, because sessions are kept in the database as well.
112. ✅ 15 Dec 2026 — Pushed all of it and checked the live database: all 20 changes applied, nothing pending, and no difference between the live database and the project's own description of it.

---

Docs index → [docs/00-README.md](docs/00-README.md)
