# Demo Plan: OC Vehicles

The demo follows one trip from start to finish, told by the people who touch it. A **requester** asks for a vehicle. An **area admin** approves the trip and assigns a vehicle. Something breaks and **maintenance** fixes it. Then the **admin** shows how the whole system is set up. Each act adds a role, so the audience sees the app grow from one simple screen to the full tool.

The plan is modular because the presentation length isn't fixed yet. Each step is marked:

- ⭐ **Core**: always show it. These steps make the app stand out.
- ➕ **If time**: show it when there's room.
- 🔜 **Coming soon**: a planned feature. Show it if it's built by demo day. Otherwise, mention it in one sentence at that point.

There are suggested cuts at the end: [5, 10, and 15+ minutes](#suggested-cuts).

---

## What makes the app stand out (the thread through the whole demo)

1. **It stops bad assignments before they happen.** When you assign a vehicle, the app blocks ones that are retired, out of service, or already booked. It warns you if service will come due *during* the trip, if the plate expires first, or if a driver's license expires first.
2. **It predicts, not just records.** It estimates a trip's mileage with Google Routes, estimates each vehicle's current mileage from its trips, and works out when each service is next due by miles or by days.
3. **The loop is closed.** An issue report becomes a maintenance need. That takes the vehicle out of service and flags the trips it affects. A logged service visit then closes the need and brings the vehicle back.
4. **Every role sees its own app.** Sign-in sends each role to the work waiting for it. The sidebar shows only the pages that role can use, with counts of what needs attention.
5. **It's consistent and polished.** Every form and list behaves the same way: unsaved-change warnings, remembered list or calendar views, custom empty-state illustrations, and staff-only notes.

Use these words when introducing a step, so each feature is tied back to a reason it matters.

---

## Before the demo

- [ ] Run `npm run seed -- --keep <your-email>` the morning of the demo. Dates are relative to the seed day, so all the "story" rows below will be correct.
- [ ] Set `DEV_LOGIN=true` and use the **Developer sign-in** for persona switching (the password is `password`). Dev sign-in **only works in development builds**, so either demo on localhost or set up real Google accounts with these roles on the deployed site.
- [ ] Open one browser profile (or incognito window) per persona and sign in to each ahead of time, so switching roles is one click:
  - `requester@oc.edu`: requester
  - `areaadmin@oc.edu`: area admin, Athletics
  - `maintenance@oc.edu`: maintenance
  - `admin@oc.edu`: admin
  - (optional) `multirole@oc.edu`: maintenance plus area admin for Music and Theatre
- [ ] Check that the Google Maps key works: open a new request and search for an address. Creating a request live makes a billed Google Routes call.
- [ ] Have an area logo image ready to upload.
- [ ] Record a backup screen capture of the core path in case the Wi-Fi or Google APIs fail.

---

## Act 1: The requester ("I need a van for Saturday")

**Persona:** `requester@oc.edu`

| # | Tier | Show | Say / highlight |
|---|------|------|-----------------|
| 1 | ⭐ | **Sign in with Google.** Show the OC Google button on the login page, then use the pre-signed-in requester window. | Anyone at OC can sign in. There are no new passwords and no account requests. |
| 2 | ⭐ | **My Requests home.** Switch between the list and calendar views. Leave the page and come back to show that it remembers the view. | A requester sees only their own trips. 🔜 *Dashboards will replace this with a "what needs my attention" home for every role.* |
| 3 | ⭐ | **Create a request.** Pick the area. Add **several destinations in order**, starting and ending at campus. Add a **custom stop** using the Google address search. Add **more than one driver**. Set dates, times, and passenger count. | Point out the **estimated mileage** calculated from the actual route. That number feeds the vehicle checks in Act 2. |
| 3a | 🔜 | **CDL on the driver picker** (Feature 22). The driver dropdown shows who has a CDL. A warning appears if there are many passengers and no selected driver has a CDL. | The requester learns early that the trip needs a CDL driver, not on the morning of the trip. |
| 4 | ➕ | **Unsaved-changes guard.** Start editing, then try to navigate away. | Every form in the app behaves the same way. |
| 5 | ⭐ | **Notes on the request.** Add a note such as "Can we leave at 6am?" | Notes are a conversation thread on the request. Staff will reply in Act 2. |
| 6 | ➕ | **Profile.** Show the user's roles, driver record, and activity. | 🔜 *Driver sign-up (Feature 20): a user can register as a driver here, and an admin approves it.* |

---

## Act 2: The area admin ("Approve it and assign the right vehicle")

**Persona:** `areaadmin@oc.edu` (Athletics)

| # | Tier | Show | Say / highlight |
|---|------|------|-----------------|
| 7 | ⭐ | **Role-aware landing.** Signing in opens **Requests → needs action**, not My Requests. Show the **sidebar groups** (Trips / Fleet / Setup / Administration) and the **badge counts**. | The app opens on the work that's waiting for you. 🔜 *A per-user dashboard will expand this.* |
| 8 | ⭐ | **Requests in a table and a calendar.** Search and filter by area, destination, driver, date, or vehicle. | An area admin sees only the areas they manage. |
| 9 | ⭐ | **Assign vehicles: the safety net.** Open a request and click **Assign vehicles**. Walk through the seeded cases:<br>• **Choir tour: Abilene and Lubbock** (`MUS-B01`): available, but the trip's miles take it past its next oil change<br>• **Soccer match at Southern Nazarene** (`ATH-S01`): oil change comes due by date before the trip<br>• **International student airport run** (`STU-V01`): the plate expires before the trip<br>• Retired, out-of-service, and double-booked vehicles **can't be picked at all** | **This is the main moment of the demo.** Other systems only record trips. This one tells you a trip will go wrong before it does. |
| 9a | 🔜 | **CDL check on assignment** (Feature 22). Vehicle types can require a CDL, and the assign dialog warns about vehicles the selected drivers aren't allowed to drive. | This adds the driver to the same safety net as the vehicle. |
| 10 | ⭐ | **Problems with vehicles already assigned.** Open:<br>• **Track meet at Oklahoma State**: `ATH-V01` is out of service (brakes) and the trip is in 3 days<br>• **Cross country meet at UCO**: `ATH-V03` is retired but still assigned<br>• **Recruiting dinner in Norman** / **Coaching clinic at Oklahoma State**: `ATH-C01` is booked for both overlapping trips<br>• **Honor choir clinic in Tulsa**: a driver's license expires before the trip ends<br>Then show the filter for **requests whose vehicles have problems**. | Things change after a trip is approved. The app keeps checking and brings the problems back to you. |
| 11 | ⭐ | **Reply to the requester's note**, then add a **staff-only note**. Switch to the requester window to show that they see the reply but not the staff note. | Staff can talk internally on the same record without a separate channel. |
| 12 | ⭐ | **Vehicle type instructions.** Open a vehicle type. Show the default instructions, then this area's override. Show the **variables** (driver name, pickup time, and so on). Open **Truck** to show the "No default instructions" warning. | 🔜 ***Emails:** these instructions become the email the requester receives when a vehicle is assigned. Send one live if it's built.* |
| 13 | ➕ | **Drivers.** Show the "Licenses to renew" badge, the expired license, the license expiring in 12 days, and the drivers without an app account. | 🔜 ***Cron jobs:** a nightly job will send renewal reminders automatically.* 🔜 *A CDL field on each driver (Feature 22).* |
| 14 | ➕ | **Destinations.** Find a custom stop that someone typed on a request and mark it **Official** so it shows up for everyone. | The list of common destinations grows from real trips. |

---

## Act 3: Something breaks ("The brakes feel soft")

**Personas:** requester → area admin → maintenance

| # | Tier | Show | Say / highlight |
|---|------|------|-----------------|
| 15 | ⭐ | **Requester reports an issue.** Use the guided form with the issue-type picker, linked to their trip. | Anyone can report a problem in under 30 seconds. |
| 16 | ⭐ | **Area admin turns the report into a maintenance need.** Open the report and click create maintenance need. The details are already filled in. Mark it **out of service** and assign it to a maintenance worker. | One click turns a complaint into a work order. |
| 17 | ⭐ | **The vehicle goes out of service on its own, and the app warns about booked trips.** Show the affected-trips notice and the vehicle's new status. | This connects back to step 10: the app noticed the problem and showed the area admin which trips it affects. |
| 18 | ⭐ | **Maintenance landing.** Switch to `maintenance@oc.edu`. They land on **Maintenance Needs → Assigned to me**, and the sidebar shows only what a maintenance user needs (no issue reports). Show the "Nothing to do. Enjoy your day!" empty state if one is available. | The app looks different for each role. 🔜 *A maintenance dashboard will expand this.* |
| 19 | ⭐ | **The vehicle page.** Show the status card with the **reason** for the status, the **estimated current mileage and how it's calculated** (from trips), the **next due date for each service type**, the problem list, recent mileage readings, and recent service visits. | One page answers "can this vehicle go out, and if not, why not?" |
| 20 | ⭐ | **Log a service visit.** Enter one odometer reading that covers several service types, and close the maintenance need from the visit. The vehicle returns to **Available**. You can also point to `THE-V01`, **Brake pedal feels soft**, which is already closed by a visit in the seed data. | The loop is closed: report → need → service → back on the road. |
| 21 | ➕ | **Service calendar and mileage log.** Show the readings in order, with what each reading came from. | The history is complete enough to check later. |
| 22 | ➕ | **Vehicles → Needs attention.** Show `MUS-C01` (overdue by miles), `FAC-T01` (due soon by miles), `STU-B01` (overdue by date, on a trip today), and `ADM-S01` (bought this month, never serviced). | 🔜 ***Cron jobs and emails:** a nightly job will email maintenance when service comes due or a plate is expiring.* |

---

## Act 4: The admin ("Who can do what, and where")

**Persona:** `admin@oc.edu`

| # | Tier | Show | Say / highlight |
|---|------|------|-----------------|
| 23 | ⭐ | **Users and roles.** Search and filter users, open one, and grant roles. Show `multirole@oc.edu`, who has maintenance plus area admin for two areas. | A person can hold several roles, and area admin is limited to specific areas. |
| 24 | ⭐ | **Access is enforced.** In the requester window, paste an admin URL. The app sends them home with a "no access" notice. Then sign out, open a deep link, and sign in: the app returns to that page. | Access is checked on the server, not just hidden in the menu. |
| 25 | ➕ | **Areas with logos.** Upload a logo and show it in the app. | |
| 26 | ➕ | **Setup lists.** Vehicle types, service types (schedules by miles, days, or both), and vehicles filtered by status, type, make, model, color, or year. 🔜 *The "Requires CDL" setting on vehicle types.* | |
| 27 | ➕ | **Data protection.** Try to delete an area or vehicle type that still has vehicles, then try to retire a booked vehicle. | The app won't let you lose history or leave a trip without a vehicle without a warning. |

---

## Closing: What's next

Close by summarizing the planned features in one slide or one sentence each, if they aren't already shown:

- **CDLs**: vehicle types that require one, drivers who have one, and checks on both the request and the assignment.
- **Emails**: vehicle-type instructions sent to requesters when a vehicle is assigned, plus status updates.
- **Cron jobs**: nightly checks that send reminders for expiring licenses and plates and for service coming due.
- **Dashboards**: a personal home page for every role that shows what that person needs to work on.
- **Driver sign-up**: users register themselves as drivers.

If any of these are built by demo day, move them into their 🔜 spots above and drop them from this list. The **dashboard** fits best as the opening shot of each act (steps 2, 7, and 18), so the audience sees each role's starting point first.

---

## Suggested cuts

| Length | Show |
|--------|------|
| **~5 min** | 1 → 3 → 7 → **9** → 10 → 16 → 17 → 19 → 20. Requester asks, the admin's safety net catches problems, the loop closes. Skip Act 4 and describe roles verbally. |
| **~10 min** | All ⭐ steps in Acts 1–3, then 23 and 24 from Act 4. |
| **15+ min** | Every ⭐ and ➕ step, with 🔜 features shown live where they're built. |

**Timing guide:** about 30–45 seconds per ⭐ step if it's rehearsed. The assign-vehicles step (9) deserves 1–2 minutes because it's the strongest moment.

## Notes for presenters

- **Hand off between presenters at act boundaries.** The persona changes there too, which makes the handoff feel natural ("I'm the area admin now...").
- **Keep one requester window visible** next to the others, so the staff-only note (step 11) and the access check (step 24) take a single click to show.
- **If something fails live**, say what it would have shown and move to the next ⭐ step. Don't troubleshoot on stage.
