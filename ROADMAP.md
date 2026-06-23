# CrewLink — Roadmap & parked ideas

> Note for any future session/chat working on CrewLink.
> Items here are **deliberately NOT implemented yet**. Do not build them unless
> Denys explicitly asks. They are recorded so the idea is not lost.

---

## 🅿️ PARKED — BI analytics dashboard in the admin panel

**Status: future feature. DO NOT build now.** Only start once CrewLink has real
user traffic and accumulated data — building analytics on an empty DB is pointless.

### What
Add a BI-style analytics view to the admin panel that turns the operational data
already sitting in `data/crewlink.db` into a picture of the business.

### Why
CrewLink continuously generates exactly the kind of data BI is for (signups, CV
uploads, matches, applications, Stars payments). Right now it's dead weight in
SQLite. A dashboard gives Denys (founder) visibility and could later become a
paid feature for employers/crewing agencies.

### What to track
1. **Conversion funnel** — bot starts → CV uploaded → matches received →
   applications submitted → Stars paid. Show conversion % at each step so we see
   where users drop off.
2. **Revenue** — Stars over time (day/week), paying users, ARPU.
3. **Market supply/demand** (the genuinely interesting part — real socio-economic
   indicators of the seafarer labour market): top requested positions
   (Master, Chief Engineer, AB, Oiler…), candidate nationalities, salary
   expectations.

### Data source
Already there: `data/crewlink.db` (SQLite), accessed via `src/db.js`. No new
storage needed — just aggregation queries on top.

### Two implementation options
1. **Native, single-stack (preferred):** an `/admin/analytics` page in the
   existing Node/Express + `public/` frontend, charts via Chart.js, data from
   aggregation queries in `db.js`. Keeps everything in one stack.
2. **Separate Python Dash service** reading the same `crewlink.db` file
   (Python `sqlite3` and `node:sqlite` can share the file). This reuses the exact
   pattern from Denys's bachelor diploma (SQLite → Pandas → Plotly/Dash). Faster
   to stand up if reusing diploma code, but adds a second runtime/process.

   Recommendation: go native (option 1) for production; option 2 only as a quick
   throwaway prototype.

### Origin
Idea came out of Denys's diploma project (a Python/Dash/SQLite sales BI dashboard)
in June 2026 — same pattern applies directly here. The diploma demo lives in
`C:\Users\funny\Desktop\diploma-demo`.

---

## 🅿️ PARKED — Decision Grid (weighted multi-criteria) vacancy ranking

**Status: future feature. DO NOT build now** (only when Denys asks).

### What
Upgrade how vacancies are ranked for a seafarer: instead of a simple single-criterion
sort, score each candidate↔vacancy pair across several **weighted criteria** and sort
by the combined score — i.e. a "Decision Grid" / multi-attribute weighted scoring model
that surfaces the genuinely best-fitting jobs first.

### Why
Current matching (`db.js` `matchesRow`/`scoreRow`, `server.js` `computeMatches`) already
hard-filters by rank and softly scores vessel + salary. This formalises and extends that
into a transparent, tunable model: every match gets one **integral score**, and we can
explain exactly why a job ranked where it did.

### How (builds on existing code, not from scratch)
- Keep rank as a **hard filter**.
- For the rest, compute a **weighted sum of normalized (0..1) per-criterion scores**:
  rank/role fit, vessel-type fit, salary fit, region/joining-port proximity, posting
  freshness, source reliability — each with a weight (weights sum to 1, tune to taste).
- Sort descending by the integral score. Extend the existing `fitReason` / "WHY THIS
  FITS" block to show the score breakdown so the ranking is explainable to the user.

### Origin
From the Decision Grid / multi-attribute evaluation method in Denys's diploma
(June 2026). Same idea, applied to ranking vacancies for clients.
