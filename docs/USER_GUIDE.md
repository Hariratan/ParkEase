# User guide — ParkEase P07

Two audiences: **students** who need to park, and **parking administrators** who keep the records
honest. Everything below matches what the app actually does.

---

## Part 1 — For students

### Create an account

1. Open the site and choose **Create account** (top right, or the button in the hero).
2. Fill in your full name, university email, registration number (optional) and usual vehicle.
3. Choose a password of at least 8 characters containing a letter and a number.
4. Tick the advisory notice and submit.
5. If your university has email confirmation switched on, open the verification link before signing in.

Your email is used for sign-in and password resets only. Your registration number is visible to you and
to administrators — never to other students.

### Sign in and out

- **Sign in** from the header. After signing in you land on your dashboard (administrators land on the
  console). The dashboard greets you by the name on your profile — “Welcome back, Hari!” — and simply
  says “Welcome back!” if no name is stored.
- **Sign out** is in the header on desktop and in the menu on mobile.
- Forgot your password? **Sign in → Forgot password**, enter your email, open the link, and set a new
  one. The link can only be used for the account it was sent to.

### Your dashboard

The dashboard answers one question: *where do I park for my next class?*

- Choose **Two-wheeler** or **Four-wheeler**. Bicycle parking is not recorded in the campus source, so
  that option is disabled and labelled.
- Choose your **academic building**, or leave it on “Any building”.
- **Show suitable parking** opens the finder with those filters applied.
- **Campus status at a glance** shows how many areas are currently recorded as available, occupied,
  unknown or unverified. It is a record, not a live count.
- **Suggested for …** lists three areas suited to your vehicle, student-accessible first.
- **Recently viewed** keeps the last six areas you opened, in this browser only. “Clear history”
  removes them.

### Find parking

The finder is the main tool. Filters combine, and every filter appears in the address bar so a search
can be bookmarked or shared.

| Filter | What it does |
| --- | --- |
| Search | Matches area name, parking code (e.g. `P-13`), location text and building names |
| Vehicle type | Shows areas that accept that vehicle; areas whose source row does not state a vehicle type are still shown and labelled |
| Academic building | Shows areas that serve the selected block |
| Parking category | Day, hostel, designated, reserved, VIP or supplementary |
| Access permissions | Who may use the area: students, staff, residents, visitors, vendors, mixed or restricted |
| Recorded status | Available, occupied, unknown or unverified |
| Sort | Recommended (student-accessible and recorded-available first), name, category |

- **Active filters** appear as chips under the count; remove one with its × or clear everything with
  **Clear all** / **Reset filters**.
- On a phone, **Filters** opens the panel above the results.
- **No results** is a normal outcome: reset the filters or open the map and browse.

### Read a parking area

Open any card to see:

- **Category, access label and vehicle types** — who the area is for.
- **Where it is**, its primary building, the timings printed in the source, and its parking code.
- **Buildings served** — tap one to see every area that serves that block.
- **Rules and restrictions**, including the source’s own wording for authorised users and any special
  condition such as event-only parking.
- **Recorded availability** with the last update time, its age, and whether it came from an
  administrator or the brochure import.
- **Map position** — a solid pin if coordinates are verified, a dashed placeholder otherwise.
- **Areas serving the same buildings**, for a second option.
- **Report an issue**, which opens the feedback form with the area preselected.

**Directions** appear only when the area’s coordinates are verified. Until then the app says so rather
than guessing a route — use the location description and campus signage.

### Use the campus map

- Pins are coloured by recorded status: green available, red occupied, navy unknown/unverified.
- **Dashed pins** are approximate placeholders, not real coordinates. The banner under the map says so.
- Tap a pin to open its panel; the pin list on the right does the same.
- **Show my position** asks the browser for your location and draws one blue dot. It is never sent to
  the server, stored or shared. Decline and everything else still works.
- Zoom with the +/− controls or pinch. Scrolling the page does not zoom the map accidentally on
  desktop.

### Send feedback

**Feedback** in the navigation opens the form.

1. Pick the kind: parking experience, problem, suggestion or general.
2. Optionally link a parking area.
3. Write a subject and a description of at least 20 characters.
4. Tick the contact box only if you are happy for an administrator to email you.
5. Send.

Your previous submissions and their statuses (New, In review, Resolved) are listed beside the form. Do
not include other people’s personal details.

To prevent spam, an account can send up to five reports in ten minutes. Hitting that limit shows
“Too many requests. Please wait a moment and try again.” and the form keeps your text.

A useful report says **where, when and what you saw** — for example “Block 25 rear two-wheeler row,
10:15 am, full, no sign at the entrance”.

### Manage your profile

**Profile** (your name in the header) lets you change your name, registration number and vehicle
preference. Your email is managed by authentication and is read-only here. **Change password** starts
the reset flow; **Sign out** ends the session.

---

## Part 2 — For administrators

Administrator access is granted by the project owner with one SQL statement —
`select public.grant_admin_role('your.admin@lpu.co.in');` — see
[`DATABASE_SETUP.md`](DATABASE_SETUP.md#4-create-the-administrator). There is no promotion button in
the app, and a student who types `/admin` sees an “Administrator access required” screen, not the
console. Every administrative change is recorded in an audit trail.

### Overview

`/admin` shows:

- Total parking areas and how many are published.
- Recorded available, recorded occupied, and “no current record”.
- New feedback count and total submissions.
- A warning when any area still lacks verified coordinates.
- Recent feedback and the status breakdown.

### Manage parking areas

**Parking areas** lists every record, including unpublished ones (marked **Hidden**).

- **Search** by name, code or location.
- **Add parking area** opens an empty form; **Edit** opens the existing record.
- **Delete** asks for confirmation and removes the area and its status row. Feedback that referenced it
  is kept.

The form has four sections:

1. **Identity** — name, parking code, category, access scope and the campus location description.
2. **Vehicles and buildings** — vehicle types (at least one), a primary building for cards, and every
   building the area serves. Tick all blocks the source says it serves; the building filter depends on
   this list.
3. **Rules and timings** — rules, timings, authorised users (source wording) and special conditions.
   Copy the campus wording rather than paraphrasing.
4. **Coordinates** — click the map to drop a pin, or type latitude/longitude. Tick **verified** only
   when the parking team has confirmed the position; that enables walking directions and a solid pin.

**Published** controls whether students see the area. Switch it off instead of deleting when a rule is
suspended during exams or an event.

> Record only what you can support. The form does not ask for capacities or free-space counts, because
> the campus source has none and this app does not measure them.

### Update availability

**Availability** is the routine task during term.

1. Find the area (search or filter by category).
2. Choose **Available**, **Occupied**, **Unknown** or **Unverified**.
3. Add a short note, for example “Checked 10:20, two rows free”.
4. **Save**. The save stores the time and your account automatically.

Use **Unknown** when nobody has looked recently. Never mark an area available because it is usually
free — the badge tells students a person confirmed it.

The student-facing rules are:

| Status | Meaning shown to students |
| --- | --- |
| Available | An administrator recorded free spaces, with the time |
| Occupied | An administrator recorded the area as full |
| Availability unknown | No current record |
| Unverified | Imported from the brochure; never confirmed |

### Review feedback

**Feedback** shows every submission, newest first, with counts per status.

- Filter by status or category.
- **Read** opens the full message, the linked area and the student’s email when they allowed contact.
- **Mark in review** / **Mark resolved** (or **Reopen**) updates the status the student sees in their
  own history.
- Replies are sent from your official mailbox — the app has no outbound email.

### Data hygiene for the parking team

- Keep at least two administrators.
- Review the 35 seeded records against the current brochure each term; unpublished is better than
  wrong.
- Replace “Block 14”-style names with official building names once confirmed.
- Add coordinates area by area, marking verified only after campus security confirms them.
- Clear “Unverified” statuses during the first week of term.
- Check the feedback queue weekly.

---

## Frequently asked questions

**Does the app know how many spaces are free?**
No. It shows what an administrator last recorded. There are no sensors, cameras or gate counters.

**Why is a bicycle filter disabled?**
The campus parking source does not list bicycle parking. Showing invented bicycle areas would be
worse than saying so.

**Why are all the pins in a grid?**
No verified coordinates exist in the source. The grid is a labelled placeholder; administrators replace
it area by area.

**Can I see parking for a friend’s block?**
Yes — change the academic building filter. Access rules still apply on the ground, and the details page
says who may use each area.

**Why can’t I edit my email?**
It is the sign-in identity, managed by Supabase Auth. An administrator can change it or you can
register a new account.

**Is my location stored?**
No. Geolocation is used on the map screen only, in memory, and never sent to the server.

**What if a rule differs from what security tells me?**
Follow security. Then send feedback so the record is corrected.

**Why did a save fail with “permission” or “too many requests”?**
Your session may have expired (sign in again), the account may no longer be an administrator, or a
server-side limit was reached (feedback: five per ten minutes). The app never shows database internals —
the message is the whole story, and retrying after the wait is safe.
