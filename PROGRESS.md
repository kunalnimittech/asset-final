# Progress — what's done so far (one line each)

Dates come from the project's save history (git). ✅ = done.

**112 things done** between 27 Nov 2026 and 15 Dec 2026. Nothing was committed on 10 Dec, or between 12 and 14 Dec.

## 27 Nov 2026

1. ✅ 27 Nov 2026 — Made the project: a `frontend` folder for the website, a `backend` folder for the server.
2. ✅ 27 Nov 2026 — Website on React and Vite, with page-by-file routing.
3. ✅ 27 Nov 2026 — Server on Express, with a health check and clean error messages.
4. ✅ 27 Nov 2026 — Connected Postgres through Prisma.
5. ✅ 27 Nov 2026 — Login, sign up and log out with Better Auth.
6. ✅ 27 Nov 2026 — Google, Microsoft and Zoho sign-in.
7. ✅ 27 Nov 2026 — Fixed the server build for Vercel.
8. ✅ 27 Nov 2026 — Routed all server calls through the website, so login works in every browser.
9. ✅ 27 Nov 2026 — Deployed the website and the server as two Vercel projects.
10. ✅ 27 Nov 2026 — Roles, and a menu per role.
11. ✅ 27 Nov 2026 — Poppins font, side menu, mobile header.

## 30 Nov 2026

12. ✅ 30 Nov 2026 — Request pages: pick products, set quantity, send, follow the status.
13. ✅ 30 Nov 2026 — Admin Setup: add people, change role, pick a manager, switch someone off.
14. ✅ 30 Nov 2026 — Google and WhatsApp previews, and installable like a phone app.
15. ✅ 30 Nov 2026 — Fixed the page height on phones.
16. ✅ 30 Nov 2026 — Wrote the docs folder in Hinglish, plus two approval PDFs.
17. ✅ 30 Nov 2026 — Added Redis: Docker on the laptop, Upstash online.
18. ✅ 30 Nov 2026 — Docker for the local database and Redis, plus a test account per role.
19. ✅ 30 Nov 2026 — Split items into hardware, and software licences with seats.
20. ✅ 30 Nov 2026 — Assets page: who holds which laptop and which seat.
21. ✅ 30 Nov 2026 — The full request flow, employee through to stock person.
22. ✅ 30 Nov 2026 — Manager role, with a "To review" page.
23. ✅ 30 Nov 2026 — Inventory page: what is waiting for stock, and what is left.
24. ✅ 30 Nov 2026 — A QR sticker, a Scan page and a full history for every laptop.
25. ✅ 30 Nov 2026 — A page to print all QR stickers at once.
26. ✅ 30 Nov 2026 — Hid prices from everyone except admin, buyer and stock person.
27. ✅ 30 Nov 2026 — Logins kept in Redis, with a wrong-password limit.
28. ✅ 30 Nov 2026 — Database fix to drop an extra index.

## 01 Dec 2026

29. ✅ 01 Dec 2026 — Updated all the docs, and added flow diagrams and a weak-spots list.
30. ✅ 01 Dec 2026 — Page-by-page lists, 20 rows at a time.
31. ✅ 01 Dec 2026 — Grey loading placeholders while a page's data arrives.
32. ✅ 01 Dec 2026 — Tuned the database connection for the online server.
33. ✅ 01 Dec 2026 — "Given out" and "My team" views for managers.
34. ✅ 01 Dec 2026 — Better colour contrast across the app.

## 07 Dec 2026

35. ✅ 07 Dec 2026 — Complaints: report a problem, set a priority, attach photos or video.
36. ✅ 07 Dec 2026 — Uploads go to ImageKit, filed by person and asset.
37. ✅ 07 Dec 2026 — An in-page camera for a photo or a short clip.
38. ✅ 07 Dec 2026 — Complaint visibility set by role.
39. ✅ 07 Dec 2026 — Took work orders off the employee side.
40. ✅ 07 Dec 2026 — A manager's own request goes straight to the admin.
41. ✅ 07 Dec 2026 — Per-person permissions, with an optional end date.
42. ✅ 07 Dec 2026 — Permissions panel in Setup → Users, with a change log.
43. ✅ 07 Dec 2026 — Permission changes apply without signing out.
44. ✅ 07 Dec 2026 — Moved the session notes and the role life-cycle write-up into docs.
45. ✅ 07 Dec 2026 — Load tests on the app and on tokribazaar.com, with a report for the host.

## 08 Dec 2026

46. ✅ 08 Dec 2026 — Switching someone off takes back their laptops and seats on its own.
47. ✅ 08 Dec 2026 — A switched-off manager's reviews move up to their manager, or the admin.
48. ✅ 08 Dec 2026 — Switching someone back on returns what came off them.
49. ✅ 08 Dec 2026 — Technicians list, and a panel to send a complaint to one.
50. ✅ 08 Dec 2026 — The bell: told when something moves or waits on you, with counts.
51. ✅ 08 Dec 2026 — Opening a request or a complaint clears its notification.
52. ✅ 08 Dec 2026 — Test-data loader for the local database.
53. ✅ 08 Dec 2026 — More than one account signed in on the same device.

## 09 Dec 2026

54. ✅ 09 Dec 2026 — Search and a role filter in Setup → Users.
55. ✅ 09 Dec 2026 — Laptops-only option in the test-data loader.
56. ✅ 09 Dec 2026 — In-app Guide: every part of the app in Hinglish, with diagrams.
57. ✅ 09 Dec 2026 — Developer page: every server call, from the server's own description.
58. ✅ 09 Dec 2026 — The Guide shows each role only its own topics.
59. ✅ 09 Dec 2026 — Redrew the flow diagrams for small screens.
60. ✅ 09 Dec 2026 — Better Google listing, simpler sitemap.
61. ✅ 09 Dec 2026 — Technicians became Repair contacts, split by kind.
62. ✅ 09 Dec 2026 — Announcements: an admin notice to everybody, in the bell.
63. ✅ 09 Dec 2026 — Took the stock duties off the technician role.

## 11 Dec 2026

64. ✅ 11 Dec 2026 — Work orders: the repair job itself, kept separate from the complaint.
65. ✅ 11 Dec 2026 — A technician sees only the job handed to them.
66. ✅ 11 Dec 2026 — Four ways to send a job: in-house, warranty, authorised centre, local shop.
67. ✅ 11 Dec 2026 — Marking a job done resolves its complaint and carries the note across.
68. ✅ 11 Dec 2026 — Recent activity on the dashboard.
69. ✅ 11 Dec 2026 — Warranty service reachable mid-job, with warranty shown before handover.
70. ✅ 11 Dec 2026 — Fixed five broken links in the data, found by a full check of the project.
71. ✅ 11 Dec 2026 — My team as its own page, with a page per person.
72. ✅ 11 Dec 2026 — A manager can invite somebody to their team; the person accepts it.
73. ✅ 11 Dec 2026 — Fixed three more edge cases from a second check.
74. ✅ 11 Dec 2026 — Put the two new database changes live.

## 15 Dec 2026

75. ✅ 15 Dec 2026 — Trimmed the old checklist so the done-list lives in one place.
76. ✅ 15 Dec 2026 — Accountant role: record what a repair cost, attach the invoice, pay it once approved.
77. ✅ 15 Dec 2026 — Bills: the repair contact's invoice entered line by line, kept against the job and the asset.
78. ✅ 15 Dec 2026 — Hand a finished job to accounts from the work order itself.
79. ✅ 15 Dec 2026 — An in-house job is refused a bill.
80. ✅ 15 Dec 2026 — A warranty job opens with only the travel charge.
81. ✅ 15 Dec 2026 — HSN code and GST rate on every product.
82. ✅ 15 Dec 2026 — GST rates kept as data, not written into the code.
83. ✅ 15 Dec 2026 — A bill line copies its rate in when it is written.
84. ✅ 15 Dec 2026 — State and GST number on a repair contact — that decides CGST and SGST, or IGST.
85. ✅ 15 Dec 2026 — No GST number, no GST, and it cannot be forced.
86. ✅ 15 Dec 2026 — Three bill permissions: see, raise and pay, approve.
87. ✅ 15 Dec 2026 — Approving a bill is kept away from the accountant.
88. ✅ 15 Dec 2026 — Invoice copy as a PDF or a photo, with the name of whoever filed it.
89. ✅ 15 Dec 2026 — An asset's page shows its repair bills and what they came to.
90. ✅ 15 Dec 2026 — A switched-off accountant's unfinished bills go back to accounts.
91. ✅ 15 Dec 2026 — A 59-check test for the billing flow; it caught bills coming out with no GST.
92. ✅ 15 Dec 2026 — Bill endpoints on the Developer page, a Bills chapter in the Guide.
93. ✅ 15 Dec 2026 — Brought docs/OVERVIEW.md up to date.
94. ✅ 15 Dec 2026 — Sample-bills seed for the laptop, plus the accountant on the dev login page.
95. ✅ 15 Dec 2026 — Fixed the bill form's spacing.
96. ✅ 15 Dec 2026 — A bill prints as a one-page payment voucher.
97. ✅ 15 Dec 2026 — Ran the bills migration on the live database.
98. ✅ 15 Dec 2026 — Dropdowns match the inputs beside them, across the app.
99. ✅ 15 Dec 2026 — The Save button rides under the top bar with the running total.
100. ✅ 15 Dec 2026 — "Waiting to be billed" rows hang from the top.
101. ✅ 15 Dec 2026 — One accountant on the login page, not two.
102. ✅ 15 Dec 2026 — Read the whole project and listed what is broken: six lost links, seven edge cases.
103. ✅ 15 Dec 2026 — Deleting a person now counts bills, approvals, uploads and history too.
104. ✅ 15 Dec 2026 — Handing bills over keeps who raised them.
105. ✅ 15 Dec 2026 — Cancelling a job checks its bills first, and tells accounts.
106. ✅ 15 Dec 2026 — A job sent to accounts by mistake can be taken back.
107. ✅ 15 Dec 2026 — Switching someone off now tells work orders and accounts.
108. ✅ 15 Dec 2026 — Database clashes say what is already taken, instead of "Internal server error".
109. ✅ 15 Dec 2026 — No notifications to switched-off accounts.
110. ✅ 15 Dec 2026 — Cache markers are one-time now, so a dropped one cannot bring old answers back.
111. ✅ 15 Dec 2026 — A memory limit and eviction on the local Redis.
112. ✅ 15 Dec 2026 — Pushed it all, and checked the live database matches.
113. ✅ 17 Dec 2026 — Wrote the whole buying plan in Hinglish first, as a PDF, before any code.
114. ✅ 17 Dec 2026 — A vendor master: their state and GST number, payment terms, lead time, warranty.
115. ✅ 17 Dec 2026 — Budgets that are never deducted by hand — every rupee is counted back from the orders.
116. ✅ 17 Dec 2026 — A buy list: what people asked for and what is running low, in one place.
117. ✅ 17 Dec 2026 — A keep level on every product, edited from the inventory screen.
118. ✅ 17 Dec 2026 — Ten people asking for a laptop become one order for ten, and the app still knows whose.
119. ✅ 17 Dec 2026 — Purchase orders with the same GST maths as the bills.
120. ✅ 17 Dec 2026 — An order over budget still goes through, but it is stamped, with a written reason.
121. ✅ 17 Dec 2026 — Rejecting an order tells everyone whose request was waiting behind it.
122. ✅ 17 Dec 2026 — A vendor dashboard: their own orders, nothing of ours.
123. ✅ 17 Dec 2026 — Vendors fill their own dispatch — transporter, vehicle number, LR, boxes.
124. ✅ 17 Dec 2026 — A vendor who is not on the app: the asset manager fills it in, stamped as on their behalf.
125. ✅ 17 Dec 2026 — Counting goods in: good, rejected, a reason, serial numbers or a licence key.
126. ✅ 17 Dec 2026 — What is counted in becomes stock on its own, with the cost, the vendor and the warranty on it.
127. ✅ 17 Dec 2026 — Thirteen new permissions, and the vendor role finally has some.
128. ✅ 17 Dec 2026 — A 68-check test that drives the whole chain, from the request to the closed order.

---

Docs index → [docs/00-README.md](docs/00-README.md)
