# Feature: Dashboards

**Feature ID:** 19
**Branch pattern:** `feature/19-dashboards`
**Status:** Draft
**Created:** 2026-11-12
**Input:** Signed-in admins and area admins see a weekly request schedule and requests that need a vehicle or check-in. A requestor sees their requests and statuses. A maintenance user can open maintenance needs, vehicles, mileage, and service logs.
**Depends on:** Feature 1 [Auth], Feature 2 [Areas], Feature 3 [Roles], Feature 4 [Vehicle Types], Feature 5 [Vehicles], Feature 6 [Destinations], Feature 7 [Drivers], Feature 8 [Vehicle Requests], Feature 9 [Mileage Log], Feature 10 [Issue Reports], Feature 11 [Maintenance Needs], Feature 12 [Service Types], Feature 13 [Service Log]

---

## User Stories

### US-19.1: View role-based dashboard icons

**As a** signed-in user
**I want to** see icons for the screens my role can open
**So that** I can reach my work without opening pages I am not allowed to use

**Priority:** P1
**Independent test:** Sign in as a requester, an area admin, an admin, and a maintenance user; each home page shows only that role's icons
**Acceptance scenarios:** see ### US-19.1 under Acceptance Criteria

### US-19.2: Open a screen from an icon

**As a** signed-in user
**I want to** click an icon and open that screen
**So that** the dashboard is a set of links, not a second copy of each feature

**Priority:** P1
**Independent test:** Click **My Requests** and the request list opens; click **Vehicles** as an admin and the vehicles list opens
**Acceptance scenarios:** see ### US-19.2 under Acceptance Criteria

### US-19.3: Signed-in users only

**As a** signed-in user
**I want** the dashboard hidden from anyone who is not signed in
**So that** unauthorized persons cannot see the app's screens

**Priority:** P2
**Independent test:** An unsigned visit to `/` or `/my-requests` redirects to `/login`
**Acceptance scenarios:** see ### US-19.3 under Acceptance Criteria

### US-19.4: Weekly request schedule

**As a** signed-in admin or area admin
**I want to** see a weekly schedule of vehicle requests, with each request's status and vehicle
**So that** I can see the week without opening the full requests page

**Priority:** P1
**Independent test:** Sign in as admin and the home page shows this week's requests with status and vehicle; an area admin sees only their area
**Acceptance scenarios:** see ### US-19.4 under Acceptance Criteria

### US-19.5: Requests that need a vehicle or check-in

**As a** signed-in admin or area admin
**I want to** see the requests that need a vehicle or need to be checked in
**So that** I can finish those requests

**Priority:** P1
**Independent test:** The home list includes `awaiting_vehicle` and `reserved` requests in the user's scope, and leaves out the other statuses
**Acceptance scenarios:** see ### US-19.5 under Acceptance Criteria

### US-19.6: Requestor sees their requests and statuses

**As a** signed-in requestor
**I want to** see all my requests and each request's status
**So that** I know where each of my requests stands

**Priority:** P1
**Independent test:** Sign in with no admin, area admin, or maintenance role and the home page lists only that user's requests and statuses
**Acceptance scenarios:** see ### US-19.6 under Acceptance Criteria

### US-19.7: Maintenance opens vehicles, mileage, and service logs

**As a** signed-in maintenance user
**I want to** view maintenance needs, view the vehicle list, log mileage, and log a service done on a vehicle
**So that** I can record repairs, oil changes, and tire replacements

**Priority:** P1
**Independent test:** A maintenance user opens the vehicle list, then a vehicle's mileage log and service log
**Acceptance scenarios:** see ### US-19.7 under Acceptance Criteria

---

## Requirements

### Functional Requirements

- **FR-001**: `/` (route name `home`) MUST be the dashboard for every signed-in user. It MUST NOT require a role.
- **FR-002**: An icon MUST be shown only when that user can already open its route. The check is Feature 3's `canOpen()`: no `meta.roles` means every signed-in user, and an admin passes every role list.
- **FR-003**: The weekly schedule and the needs list MUST read Feature 8 `GET /api/requests`. A requestor's list MUST read `GET /api/me/requests`. This feature adds no endpoint.
- **FR-004**: Feature 8's **My Requests** view MUST move from `/` to `/my-requests` (route name `my-requests`). Its heading, table, calendar, and **New Request** action stay on that page. The nav label stays **My Requests** for every signed-in user.
- **FR-005**: Each icon MUST use that route's nav label and icon, and MUST link to that route.
- **FR-006**: An admin or area admin home page MUST show the current week of vehicle requests. Each item shows the request, its status, and its vehicle. An area admin sees only requests in areas they administer.
- **FR-007**: An admin or area admin home page MUST list requests in their scope whose status is `awaiting_vehicle` (needs a vehicle) or `reserved` (needs check-in). Other statuses MUST NOT be in that list.
- **FR-008**: A signed-in user who is not an admin, area admin, or maintenance user MUST see all of their own requests and each status on the home page. Another user's request MUST NOT appear.
- **FR-009**: A maintenance user MUST be able to open the vehicle list, a vehicle's mileage log, and a vehicle's service log. Creating or editing a vehicle stays limited to admin and area admin. Feature 9's mileage log and Feature 13's service log MUST allow a maintenance user.

---

## Assumptions

- The dashboard uses the existing page shell. Icons are links. The schedule and lists use Feature 8's requests. This feature does not create a request status.
- Needs a vehicle means Feature 8 status `awaiting_vehicle`. Needs check-in means status `reserved`. Check-in itself stays on the request page, which sets `returned`.
- A service done on a vehicle is a Feature 13 service log. Repair, oil change, and tire replacement are service types on that log, not separate screens.
- This feature adds no API and no table.
- Feature 8 made `/` the **My Requests** list. This feature changes that home. Feature 8 tests that open `/` for My Requests open `/my-requests` instead, with a comment naming Feature 19. Feature 8's spec file stays as it was.
- Mileage and service logs stay on the vehicle. They have no home-page icon of their own. A maintenance user reaches them from a vehicle.
- An area admin's schedule, needs list, vehicles, requests, issue reports, and maintenance needs stay inside their areas. **Destinations** stay global.

## Edge Cases

- Unauthenticated visit to `/` → redirect to `/login`.
- Unauthenticated visit to `/my-requests` → redirect to `/login`.
- A signed-in user with no `admin`, `area_admin`, or `maintenance` role sees their own requests and statuses, plus the **My Requests** and **Issue Reports** icons.
- An admin sees every icon, including icons whose route lists only `area_admin`.
- A request with no vehicle shows **No vehicle** on the schedule and the needs list.
- No requests this week → **No requests this week.**
- No requests need a vehicle or check-in → **No requests need a vehicle or check-in.**
- A requestor with no requests → **You have not submitted any requests.**

## Success Criteria

- **SC-001**: Every Gherkin scenario has at least one automated test before merge.
- **SC-002**: An admin and an area admin see the weekly schedule and the needs list. A requestor sees their own requests and statuses. A maintenance user can open vehicles, mileage, and service logs.
- **SC-003**: `npm test` passes for the dashboard view. Feature 8's My Requests tests still pass on `/my-requests`.

---

## Data Ownership & Isolation

The home page is available to any signed-in user. Request rows come from Feature 8 and keep that feature's scope. An area admin sees requests in areas they administer. A requestor sees requests they created. Maintenance does not see the admin schedule or the needs list.

| Rule | Requirement |
|------|-------------|
| **Read scope** | No new read endpoint. `GET /api/requests` feeds the schedule and the needs list. `GET /api/me/requests` feeds the requestor's list. |
| **Write scope** | The dashboard does not create, edit, or delete a request. Mileage and service logs keep Feature 9 and Feature 13's write rules, now also open to maintenance. |
| **Create scope** | No new records on the dashboard. |

---

## API Requirements

This feature adds no endpoints. It uses Feature 8's `GET /api/requests` and `GET /api/me/requests`.

---

## Screen Requirements

### [View: Dashboard] — route name `home` (`/`)

**Single Vue view** (`Dashboard.vue`) — no sidebar / main-panel split.

- Heading: **Dashboard**
- Nav label **Dashboard**, icon `mdi-view-dashboard-outline`, pinned, for every signed-in user.
- An admin or area admin sees a weekly schedule for the current week. Each item shows the request purpose, the status, and the vehicle's university id, or **No vehicle**. Previous and next week move the week. An item opens that request.
- An admin or area admin sees a list headed **Needs a vehicle or check-in**. It lists the same scope of requests whose status is `awaiting_vehicle` or `reserved`, with the purpose, status, and vehicle. An item opens that request.
- A requestor sees a list of their requests. Each row shows the purpose and the status.
- Icons follow the sidebar groups. An icon is omitted when `canOpen()` is false for that route, except **Vehicles**, which maintenance can also open.

| Group | Icon | Route | Shown when |
|-------|------|-------|------------|
| — | **My Requests** | `/my-requests` | Every signed-in user |
| Trips | **Requests** | `/requests` | Admin or area admin |
| Trips | **Drivers** | `/drivers` | Admin or area admin |
| Trips | **Destinations** | `/destinations` | Admin or area admin |
| Fleet | **Vehicles** | `/vehicles` | Admin, area admin, or maintenance |
| Fleet | **Vehicle Types** | `/vehicle-types` | Admin |
| Fleet | **Issue Reports** | `/issue-reports` | Every signed-in user |
| Fleet | **Service Types** | `/service-types` | Admin, area admin, or maintenance |
| Fleet | **Maintenance Needs** | `/maintenance-needs` | Admin, area admin, or maintenance |
| Administration | **Users** | `/users` | Admin |
| Administration | **Areas** | `/areas` | Admin |

- Each icon uses that nav item's icon and label. Clicking it opens the route.
- **Loading state:** none. Roles are already loaded before the route renders.
- **Error state:** none. A missing permission hides the icon.
- **Empty state:** **No requests this week.** **No requests need a vehicle or check-in.** **You have not submitted any requests.**
- A vehicle page shows **Mileage log** and **Service log** to admin, area admin, and maintenance. **Mileage log** opens Feature 9. **Service log** opens Feature 13, where the service type is the repair, oil change, or tire replacement.

### [View: My Requests] — route name `my-requests` (`/my-requests`)

Feature 8's view moves here unchanged. Heading stays **My Requests**.

**Implementation note:** one new view, `Dashboard.vue`. Do not copy list screens into it.

---

## Key Entities

- **Dashboard icon**: A link to an existing screen. It is not a stored record. Whether it shows depends on the signed-in user's roles.

---

## Data Model Requirements

No new table. No new column.

---

## Acceptance Criteria (Gherkin)

### US-19.1 — View role-based dashboard icons

#### Scenario: Requester dashboard shows My Requests and Issue Reports

- **Given** I am signed in
- **And** I do not have role `admin`, `area_admin`, or `maintenance`
- **When** I open `/`
- **Then** I see **My Requests** and **Issue Reports**
- **And** I do not see **Requests**, **Drivers**, **Destinations**, **Vehicles**, **Vehicle Types**, **Service Types**, **Maintenance Needs**, **Users**, or **Areas**

#### Scenario: Area admin dashboard shows trip and fleet icons for their role

- **Given** I am signed in as area admin of Athletics
- **When** I open `/`
- **Then** I see **My Requests**, **Requests**, **Drivers**, **Destinations**, **Vehicles**, **Issue Reports**, **Service Types**, and **Maintenance Needs**
- **And** I do not see **Vehicle Types**, **Users**, or **Areas**

#### Scenario: Admin dashboard shows every icon

- **Given** I am signed in as admin
- **When** I open `/`
- **Then** I see **My Requests**, **Requests**, **Drivers**, **Destinations**, **Vehicles**, **Vehicle Types**, **Issue Reports**, **Service Types**, **Maintenance Needs**, **Users**, and **Areas**

#### Scenario: Maintenance dashboard shows upkeep icons

- **Given** I am signed in as a maintenance user
- **And** I do not have role `admin` or `area_admin`
- **When** I open `/`
- **Then** I see **My Requests**, **Issue Reports**, **Service Types**, **Maintenance Needs**, and **Vehicles**
- **And** I do not see **Requests**, **Drivers**, **Destinations**, **Vehicle Types**, **Users**, or **Areas**

### US-19.2 — Open a screen from an icon

#### Scenario: User opens My Requests from the dashboard

- **Given** I am signed in on the dashboard
- **When** I click **My Requests**
- **Then** I am on `/my-requests`
- **And** the heading is **My Requests**

#### Scenario: Admin opens Vehicles from the dashboard

- **Given** I am signed in as admin on the dashboard
- **When** I click **Vehicles**
- **Then** I am on `/vehicles`

#### Scenario: My Requests is no longer the home page

- **Given** I am signed in
- **When** I open `/`
- **Then** the heading is **Dashboard**
- **And** the request table is not on this page

### US-19.3 — Signed-in users only

#### Scenario: Un-signed-in user accesses the dashboard

- **Given** I am not signed in
- **When** I navigate to `/` by URL
- **Then** I am redirected to `/login`

#### Scenario: Un-signed-in user accesses My Requests

- **Given** I am not signed in
- **When** I navigate to `/my-requests` by URL
- **Then** I am redirected to `/login`

### US-19.4 — Weekly request schedule

#### Scenario: Admin sees the weekly schedule with request, status, and vehicle

- **Given** I am signed in as admin
- **And** a request with purpose `Campus visit`, status `reserved`, and vehicle `V-100` falls in the current week
- **When** I open `/`
- **Then** the weekly schedule shows `Campus visit`, `reserved`, and `V-100`

#### Scenario: Area admin weekly schedule is limited to their area

- **Given** I am signed in as area admin of Athletics
- **And** an Athletics request falls in the current week
- **And** a Music request falls in the current week
- **When** I open `/`
- **Then** the weekly schedule shows the Athletics request
- **And** the weekly schedule does not show the Music request

#### Scenario: Requestor does not see the weekly schedule

- **Given** I am signed in
- **And** I do not have role `admin` or `area_admin`
- **When** I open `/`
- **Then** I do not see the weekly schedule

### US-19.5 — Requests that need a vehicle or check-in

#### Scenario: Admin sees requests that need a vehicle or check-in

- **Given** I am signed in as admin
- **And** a request with status `awaiting_vehicle` exists
- **And** a request with status `reserved` exists
- **And** a request with status `pending` exists
- **When** I open `/`
- **Then** **Needs a vehicle or check-in** shows the `awaiting_vehicle` request and the `reserved` request
- **And** it does not show the `pending` request

#### Scenario: Area admin needs list is limited to their area

- **Given** I am signed in as area admin of Athletics
- **And** an Athletics request with status `awaiting_vehicle` exists
- **And** a Music request with status `reserved` exists
- **When** I open `/`
- **Then** **Needs a vehicle or check-in** shows the Athletics request
- **And** it does not show the Music request

### US-19.6 — Requestor sees their requests and statuses

#### Scenario: Requestor sees all their requests and statuses

- **Given** I am signed in
- **And** I do not have role `admin`, `area_admin`, or `maintenance`
- **And** I have a request with purpose `Campus visit` and status `reserved`
- **When** I open `/`
- **Then** I see `Campus visit` and `reserved`

#### Scenario: Requestor does not see another user's request

- **Given** I am signed in
- **And** I do not have role `admin` or `area_admin`
- **And** another user has a request with purpose `Music trip`
- **When** I open `/`
- **Then** I do not see `Music trip`

### US-19.7 — Maintenance opens vehicles, mileage, and service logs

#### Scenario: Maintenance user views the vehicle list

- **Given** I am signed in as a maintenance user
- **And** I do not have role `admin` or `area_admin`
- **When** I click **Vehicles**
- **Then** I am on `/vehicles`

#### Scenario: Maintenance user logs mileage for a vehicle

- **Given** I am signed in as a maintenance user
- **And** a vehicle exists
- **When** I open that vehicle and click **Mileage log**
- **Then** I am on that vehicle's mileage log

#### Scenario: Maintenance user logs a service done on a vehicle

- **Given** I am signed in as a maintenance user
- **And** a vehicle exists
- **When** I open that vehicle and click **Service log**
- **Then** I am on that vehicle's service log

---

## Test Coverage Map

| Story | Scenario | Test file | Test name |
|-------|----------|-----------|-----------|
| US-19.1 | Requester dashboard shows My Requests and Issue Reports | `frontend/tests/Dashboard.test.js` | `Requester dashboard shows My Requests and Issue Reports` |
| US-19.1 | Area admin dashboard shows trip and fleet icons for their role | `frontend/tests/Dashboard.test.js` | `Area admin dashboard shows trip and fleet icons for their role` |
| US-19.1 | Admin dashboard shows every icon | `frontend/tests/Dashboard.test.js` | `Admin dashboard shows every icon` |
| US-19.1 | Maintenance dashboard shows upkeep icons | `frontend/tests/Dashboard.test.js` | `Maintenance dashboard shows upkeep icons` |
| US-19.2 | User opens My Requests from the dashboard | `frontend/tests/Dashboard.test.js` | `User opens My Requests from the dashboard` |
| US-19.2 | Admin opens Vehicles from the dashboard | `frontend/tests/Dashboard.test.js` | `Admin opens Vehicles from the dashboard` |
| US-19.2 | My Requests is no longer the home page | `frontend/tests/Dashboard.test.js` | `My Requests is no longer the home page` |
| US-19.3 | Un-signed-in user accesses the dashboard | `frontend/tests/Dashboard.test.js` | `Un-signed-in user accesses the dashboard` |
| US-19.3 | Un-signed-in user accesses My Requests | `frontend/tests/Dashboard.test.js` | `Un-signed-in user accesses My Requests` |
| US-19.4 | Admin sees the weekly schedule with request, status, and vehicle | `frontend/tests/Dashboard.test.js` | `Admin sees the weekly schedule with request, status, and vehicle` |
| US-19.4 | Area admin weekly schedule is limited to their area | `frontend/tests/Dashboard.test.js` | `Area admin weekly schedule is limited to their area` |
| US-19.4 | Requestor does not see the weekly schedule | `frontend/tests/Dashboard.test.js` | `Requestor does not see the weekly schedule` |
| US-19.5 | Admin sees requests that need a vehicle or check-in | `frontend/tests/Dashboard.test.js` | `Admin sees requests that need a vehicle or check-in` |
| US-19.5 | Area admin needs list is limited to their area | `frontend/tests/Dashboard.test.js` | `Area admin needs list is limited to their area` |
| US-19.6 | Requestor sees all their requests and statuses | `frontend/tests/Dashboard.test.js` | `Requestor sees all their requests and statuses` |
| US-19.6 | Requestor does not see another user's request | `frontend/tests/Dashboard.test.js` | `Requestor does not see another user's request` |
| US-19.7 | Maintenance user views the vehicle list | `frontend/tests/Dashboard.test.js` | `Maintenance user views the vehicle list` |
| US-19.7 | Maintenance user logs mileage for a vehicle | `frontend/tests/Dashboard.test.js` | `Maintenance user logs mileage for a vehicle` |
| US-19.7 | Maintenance user logs a service done on a vehicle | `frontend/tests/Dashboard.test.js` | `Maintenance user logs a service done on a vehicle` |

---

## Agent implementation request

Copy when asking Cursor to implement this feature (`@` this file):

```text
Implement Feature 19 from @features/feature-19-dashboards.md on branch `feature/19-dashboards`.

Follow layer order in @features/framework.md (models → routes → backend tests → frontend → frontend tests).
Map every Gherkin scenario in the Test Coverage Map; run `npm test` before finishing.
If API routes, payloads, schema, or product rules changed per this spec, update @features/reference/api.md, @features/reference/data-model.md, and/or @features/reference/behavior.md in the same PR to match shipped code.
Complete Definition of Done and the merge checklist in @features/framework.md.
Do not implement behavior not in this spec.
```

**Reference updates for this feature:** `features/reference/behavior.md`

---

## Definition of Done

- [ ] Frontend implemented per this spec (**FR-001**–**FR-009** satisfied)
- [ ] **Success Criteria (SC-001**–**SC-003)** met
- [ ] All mapped tests pass (`npm test`)
- [ ] Test Coverage Map complete
- [ ] `features/reference/behavior.md` updated (home is the dashboard; My Requests is `/my-requests`)

---

## Out of Scope

- Driver sign up. A driver is a Feature 7 record, not a role. A later spec can add that form and an icon.
- CDLs. License rules stay with the driver and vehicle specs.
- UI Consistency. This page uses the existing shell, icons, and labels.
- Counts, charts, or a new summary API.
- Vehicle Type Instructions. That page is Feature 15. An icon can be added when its route exists.
- Mileage and service logs as their own home icons. Both open from a vehicle.

---

## Delivered to later features

- `/` is the dashboard. A later spec adds an icon by adding a route the user can already open.
- `/my-requests` is Feature 8's requester list.
