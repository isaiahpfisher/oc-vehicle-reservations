# Feature: Demo Feedback

**Feature ID:** 24
**Branch pattern:** `feature/24-demo`
**Status:** Done
**Created:** 2026-12-03
**Depends on:** Feature 3 [User Role Management], Feature 7 [Drivers], Feature 8 [Vehicle Requests], Feature 10 [Issue Reports], Feature 20 [Driver Sign-Up], Feature 21 [UI Consistency], Feature 22 [CDLs]

---

## User Stories

### US-24.1: See the next review step first

**As a** signed-in admin or area admin
**I want to** see a request's next step (approve, assign vehicles, mark returned) at the top of the request page
**So that** I don't have to scroll past the trip details to act on it

**Priority:** P1
**Independent test:** On a pending request, **Approve** and **Deny** appear at the top of the page
**Acceptance scenarios:** see ### US-24.1 under Acceptance Criteria

### US-24.2: Start a request in my usual area

**As a** signed-in admin
**I want to** give a user a default area
**So that** their new requests start in the right area without them having to pick it

**Priority:** P2
**Independent test:** A user whose default area is Athletics opens a new request and Area already shows Athletics
**Acceptance scenarios:** see ### US-24.2 under Acceptance Criteria

### US-24.3: Accessible color contrast

**As a** signed-in user
**I want** all text in the app to have strong contrast with its background
**So that** users with poor vision can read the app easily

**Priority:** P2
**Independent test:** Buttons, badges, and chips have sufficient color contrast throughout the app
**Acceptance scenarios:** see ### US-24.3 under Acceptance Criteria

### US-24.4: Mark my trip returned

**As a** signed-in requester, or a driver on the trip
**I want to** mark the trip returned once it has started, and report a problem with the vehicle if there was one
**So that** the office knows the vehicle is back without having to chase me

**Priority:** P1
**Independent test:** The requester of a reserved trip that started yesterday clicks **Mark returned**, and the request shows **Returned**
**Acceptance scenarios:** see ### US-24.4 under Acceptance Criteria

### US-24.6: Only pick drivers who can drive the trip

**As a** signed-in user making a request
**I want** the driver picker to list only drivers whose license lasts through the trip
**So that** I don't pick a driver the request will refuse

**Priority:** P1
**Independent test:** A driver whose license expires before the trip ends isn't in the Drivers list
**Acceptance scenarios:** see ### US-24.6 under Acceptance Criteria

### US-24.7: Simpler profile and user pages

**As a** signed-in user viewing my profile, or an admin viewing a user's page
**I want** the page to show who the person is and their details, without the activity card
**So that** the page is short and easy to scan, and requests and issue reports stay on their own pages

**Priority:** P3
**Independent test:** The profile has no activity card, and its cards sit in one centered column under the header
**Acceptance scenarios:** see ### US-24.7 under Acceptance Criteria

### US-24.8: Sign up to drive from my profile

**As a** signed-in user
**I want to** sign up as a driver from my profile with a form that works like the rest of the app
**So that** sign-up is easy to find, accepts my phone number however I type it, and records where to email me

**Priority:** P2
**Independent test:** From the profile, **Sign up to drive** opens the sign-up form; it has an Email field filled with my account email and accepts `(405) 425-1234`
**Acceptance scenarios:** see ### US-24.8 under Acceptance Criteria

### US-24.9: Add a driver from a user's page

**As an** admin
**I want to** add a driver for a user from their page
**So that** I don't have to find the user again in the driver form

**Priority:** P3
**Independent test:** On the page of a user with no driver, **Add driver** opens the new driver form with that user already chosenf
**Acceptance scenarios:** see ### US-24.9 under Acceptance Criteria

### US-24.10: Needs close only on purpose

**As a** maintenance user
**I want** a maintenance need to stay open until I close it, and to be able to edit needs made from issue reports
**So that** logging partial work doesn't mark a need completed, and I can fix it if it does

**Priority:** P1
**Independent test:** Logging service from a need leaves it Open; a maintenance user can reopen a need made from an issue report
**Acceptance scenarios:** see ### US-24.10 under Acceptance Criteria

### US-24.11: Demo with realistic data

**As a** member of the project team
**I want** a seed made for demos, with realistic OC data and each of us in a different role
**So that** non-technical audiences see a believable campus, not a wall of warnings

**Priority:** P2
**Independent test:** After `npm run seed -- --demo`, each team member signs in to their demo role and finds work waiting for them
**Acceptance scenarios:** see ### US-24.11 under Acceptance Criteria

---

## Requirements

### Functional Requirements

- **FR-001**: Users have an optional default area, set only by system admins, that pre-fills the area on their new requests.
- **FR-002**: The requester or a driver linked to the trip can mark a reserved trip returned once it has started.
- **FR-003**: All text meets WCAG AAA contrast: 7:1 for normal text, 4.5:1 for large text.
- **FR-004**: The driver picker on a request lists only drivers whose license is valid through the trip's end date.
- **FR-005**: `npm run seed -- --demo` seeds a demo dataset in place of the development one. It has realistic OC areas, people, vehicles, places, and trips around the day it runs, and few vehicle problems. The team's accounts get demo roles: `isaiah.fisher@eagles.oc.edu` admin, `j.walraven@eagles.oc.edu` area admin for Athletics, `lana.n.cutter@eagles.oc.edu` maintenance, `connor.giese@eagles.oc.edu` requester with an approved driver record, and `kathryn.murphy@eagles.oc.edu` requester. `--keep` and `--google` work the same way. The development seed (Feature 3 FR-016) is unchanged.
- **FR-006**: Changes Feature 3 FR-017: Google sign-in in development gives a `TEAM_ADMINS` email the `admin` role only when the account has no roles, so a role from the demo seed or an admin stays.
- **FR-007**: Changes Feature 8 FR-002: My Requests (`GET /api/me/requests`) also lists trips where the signed-in user is a linked driver. Each row has `isDriver`. A trip I drive but didn't request shows a **Driving** chip.

---

## Assumptions

- The default area is set by system admins only, not area admins

## Edge Cases

- Default area deleted → user's `defaultAreaId` becomes null and the next new request starts blank
- A driver's license expires on the trip's last day → listed
- I made a trip and also drive it → listed once on My Requests, with no Driving chip
- Demo data is relative to the day the seed runs. Seed it on the day of the demo (or the night before); a trip marked returned during one demo stays returned until the next seed

## Success Criteria

- **SC-001**: Every Gherkin scenario has at least one automated test before merge.
- **SC-002**: An admin can act on a request without scrolling past its details.
- **SC-003**: A requester or driver can mark a started trip returned without an admin.
- **SC-004**: A driver whose license ends before the trip does can't be picked.
- **SC-005**: An automated check fails if any theme color used for text drops below 7:1 (FR-003).
- **SC-006**: `npm test` passes.
- **SC-007**: In the demo seed, at most three vehicles show a problem, and at most one upcoming trip has a vehicle problem.

## API Requirements

No new endpoints.

---

## Screen Requirements

### [View: Profile] — Driver card

- No driver: **Drive for a trip? Sign up and an admin will review it.** and a **Sign up to drive** button. With a driver: an **Edit** button. Both go to `/driver-sign-up`.

### [View: Driver sign-up] — route name `driverSignUp`

- `FormSection`s like the admin Driver form: **Name**, **Contact** (email, phone), **License** (state, expiration). A status chip appears when the user has already signed up.
- Email is required and starts as the account email. Phone number accepts any 10 digits and is shown and saved as `405-425-1234`. The form should normalize to the that format (the backend should too)
- Cancel and a save return to the profile, with "Driver sign-up sent." or "Driver details saved." toast
- No link in the navbar or sidebar

---

## Key Entities

- No new entities.

---

## Data Model Requirements

### `users` (new column added)

| Field                               | Type    | Rules                 |
| ----------------------------------- | ------- | --------------------- |
| `default_area_id` (`defaultAreaId`) | INTEGER | Optional. FK to areas |

### Associations (in `models/index.js`)

- `user.belongsTo(area, { as: "defaultArea", foreignKey: "defaultAreaId" })`

---

## Acceptance Criteria (Gherkin)

### US-24.1: See the next review step first

#### Scenario: Review sits above the trip details

- Given I am an area admin for the request's area
- And the request is pending
- When I open the request
- Then the next step is on the request header, at the top of the page
- And Approve and Deny show above the trip details

---

### US-24.2: Start a request in my usual area

#### Scenario: Admin sets a user's default area

- Given I am an admin on a user's page
- When I pick Athletics as their default area and save
- Then their default area is Athletics

#### Scenario: API rejects an unknown default area

- Given I am an admin
- When I try to set a user's default area to an area that doesn't exist
- Then it is refused with "Invalid default area."

#### Scenario: New request starts in the default area

- Given my default area is Athletics
- When I start a new request
- Then the area is already set to Athletics
- And I can change it to another area
- And leaving without changing anything doesn't ask me to discard changes

---

### US-24.3: Read every screen easily

#### Scenario: Run color contrast checker

- Given I'm looking at a page with status chips/badges
- When I run a color contrast checker (Chrome extension)
- Then everything passes

---

### US-24.4: Mark my trip returned

#### Scenario: Requester marks a started trip returned

- Given I made a reserved trip that started yesterday
- When I mark it returned
- Then the trip is returned

#### Scenario: Driver-user marks a started trip returned

- Given I am a driver on a reserved trip that started an hour ago
- When I mark it returned
- Then the trip is returned

#### Scenario: Can't mark returned before the trip starts

- Given I made a reserved trip that starts tomorrow
- When I try to mark it returned
- Then it is refused with "You can mark the trip returned once it starts."

#### Scenario: Can't mark a non-reserved trip returned

- Given I made a trip that is still waiting for a vehicle, and its start time has passed
- When I try to mark it returned
- Then it is refused with "Only a reserved trip can be marked returned."

#### Scenario: Driver-user can't change other statuses or edit

- Given I am a driver on a reserved trip someone else made
- When I try to cancel it
- Then it is refused
- When I try to change its purpose
- Then it is refused

#### Scenario: Mark returned, then report an issue

- Given I made a reserved trip with one vehicle that started yesterday
- When I click Mark returned and confirm
- Then I see a prompt to report an issue if there is any

#### Scenario: My Requests lists trips to return

- Given I made a reserved trip that ended yesterday and one that starts next week
- When I open My Requests
- Then a Trips to return card at the top lists the ended trip, marked as ended, with a Mark returned button
- And it doesn't list the trip that hasn't started
- When I click Mark returned and confirm
- Then the trip is returned and the row asks whether anything was wrong with a vehicle

#### Scenario: API lists trips I drive with my own

- Given I made one trip, I am a driver on a trip someone else made, and another trip has neither me nor my driver record
- When I list my requests
- Then I get the trip I made and the trip I drive, and the trip I drive has `isDriver` true
- And I don't get the other trip

#### Scenario: My Requests shows trips I drive

- Given I am a driver on a trip someone else made, and I made a trip of my own
- When I open My Requests
- Then both trips are listed
- And only the trip someone else made has a Driving chip

---

### US-24.6: Only pick drivers who can drive the trip

#### Scenario: Driver picker hides drivers whose license is expired

- Given a driver has an expired license
- When the driver dropdown list is loaded for a trip
- Then it excludes that driver

#### Scenario: Driver picker hides drivers whose license ends mid-trip

- Given I am making a request that ends Dec 12
- And a driver's license expires Dec 10
- When I open the driver list
- Then that driver isn't listed
- When I change the end date to Dec 8
- Then that driver is listed

---

### US-24.7: Simpler profile and user pages

#### Scenario: Profile has no activity card

- Given I am signed in
- When I open my profile
- Then I don't see my requests, issue reports, or the count tiles and the layout still looks good

#### Scenario: User page has no activity card

- Given I am an admin
- When I open a user's page
- Then I don't see their requests, issue reports, or the count tiles and the layout still looks good

---

### US-24.8: Sign up to drive from my profile

#### Scenario: Sign-up is not in the sidebar

- Given I am signed in as any user, including an admin
- Then the sidebar has no Driver sign-up link

#### Scenario: Profile links to sign-up

- Given I haven't signed up as a driver
- When I open my profile
- Then the Driver card says "Drive for a trip? Sign up and an area admin will review it." Clicking it takes me to the form

#### Scenario: Phone number is formatted as typed

- Given I am on the driver sign-up page
- When I type (405) 425-1234 as my phone number and leave the field
- Then it shows 405-425-1234

#### Scenario: Sign-up saves email and returns to the profile

- Given I fill in the sign-up form correctly
- When I click Sign up
- Then my email and phone number are saved, with the phone number as 405-425-1234
- And I am back on my profile with the message "Driver sign-up sent."

#### Scenario: API requires a valid email

- Given I haven't signed up as a driver
- When I try to sign up without an email or with an invalid email
- Then it is refused

---

### US-24.9: Add a driver from a user's page

#### Scenario: Add driver pre-fills the user

- Given I am an admin on the page of a user with no driver
- When I click Add driver
- Then the new driver form opens with that user and their email filled in

---

### US-24.10: Needs close only on purpose

#### Scenario: Logging service leaves the need open

- Given I am on an open maintenance need
- When I log service for it without checking "Mark the maintenance need completed"
- Then the service log is saved and the need is still open

#### Scenario: Maintenance user updates a need made from an issue report

- Given I am a maintenance user and a need was made from an issue report
- When I change its status
- Then it is saved
- And linking it to a different issue report is still refused

---

### US-24.11: Demo with realistic data

#### Scenario: Demo seed gives each team member a demo role

- Given the demo seed has run
- Then Isaiah is an admin, J is an area admin for Athletics, Lana is a maintenance user, and Connor and Kathryn are requesters
- And Connor is an approved driver linked to Connor's account

#### Scenario: Demo seed has work waiting for each role

- Given the demo seed has run
- Then Athletics has requests to approve and a trip waiting for vehicles, maintenance has open needs, and Connor has a trip to mark returned
- And every trip follows the same rules as the API

#### Scenario: Demo fleet has few problems

- Given the demo seed has run
- Then only one vehicle is out of service, one has service coming due, and one is retired
- And only one upcoming trip has a vehicle problem

#### Scenario: Google sign-in keeps a team member's role

- Given developer sign-in is on and a team member already has the maintenance role
- When they sign in with Google
- Then they are still only a maintenance user

---

## Test Coverage Map

| Story    | Scenario                                                  | Test file                                                                 | Test name                                                   |
| -------- | --------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------- |
| US-24.1  | Review sits above the trip details                        | `frontend/tests/VehicleRequests.test.js`                                  | `Review sits above the trip details`                        |
| US-24.2  | Admin sets a user's default area                          | `frontend/tests/UserDetails.test.js`                                      | `Admin sets a user's default area`                          |
| US-24.2  | API rejects an unknown default area                       | `backend/tests/users.test.js`                                             | `API rejects an unknown default area`                       |
| US-24.2  | New request starts in the default area                    | `frontend/tests/VehicleRequests.test.js`                                  | `New request starts in the default area`                    |
| US-24.3  | Theme text colors meet AAA                                | `frontend/tests/Contrast.test.js`                                         | `Theme text colors meet AAA`                                |
| US-24.3  | Borders and icons meet non-text contrast                  | `frontend/tests/Contrast.test.js`                                         | `Borders and icons meet non-text contrast`                  |
| US-24.4  | Requester marks a started trip returned                   | `backend/tests/vehicleRequests.test.js`                                   | `Requester marks a started trip returned`                   |
| US-24.4  | Driver-user marks a started trip returned                 | `backend/tests/vehicleRequests.test.js`                                   | `Driver-user marks a started trip returned`                 |
| US-24.4  | Can't mark returned before the trip starts                | `backend/tests/vehicleRequests.test.js`                                   | `Can't mark returned before the trip starts`                |
| US-24.4  | Can't mark a non-reserved trip returned                   | `backend/tests/vehicleRequests.test.js`                                   | `Can't mark a non-reserved trip returned`                   |
| US-24.4  | Driver-user can't change other statuses or edit           | `backend/tests/vehicleRequests.test.js`                                   | `Driver-user can't change other statuses or edit`           |
| US-24.4  | Mark returned, then report an issue                       | `frontend/tests/VehicleRequests.test.js`                                  | `Mark returned, then report an issue`                       |
| US-24.4  | My Requests lists trips to return                         | `frontend/tests/VehicleRequests.test.js`                                  | `My Requests lists trips to return`                         |
| US-24.4  | API lists trips I drive with my own                       | `backend/tests/vehicleRequests.test.js`                                   | `API lists trips I drive with my own`                       |
| US-24.4  | My Requests shows trips I drive                           | `frontend/tests/VehicleRequests.test.js`                                  | `My Requests shows trips I drive`                           |
| US-24.6  | Driver picker hides drivers whose license is expired      | `backend/tests/drivers.test.js`                                           | `Selectable drivers are limited to the trip's end date`     |
| US-24.6  | Selectable drivers are limited to the trip's end date     | `backend/tests/drivers.test.js`                                           | `Selectable drivers are limited to the trip's end date`     |
| US-24.6  | Driver picker hides drivers whose license ends mid-trip   | `frontend/tests/VehicleRequests.test.js`                                  | `Driver picker hides drivers whose license ends mid-trip`   |
| US-24.7  | Profile has no activity card                              | `frontend/tests/Profile.test.js`                                          | `Profile has no activity card`                              |
| US-24.7  | User page has no activity card                            | `frontend/tests/UserDetails.test.js`                                      | `User page has no activity card`                            |
| US-24.8  | Sign-up is not in the sidebar                             | `frontend/tests/AppShell.test.js`                                         | `Sign-up is not in the sidebar`                             |
| US-24.8  | Profile links to sign-up                                  | `frontend/tests/Profile.test.js`                                          | `Profile links to sign-up`                                  |
| US-24.8  | Phone number is formatted as typed                        | `frontend/tests/DriverSignUp.test.js`                                     | `Phone number is formatted as typed`                        |
| US-24.8  | Sign-up saves email and returns to the profile            | `frontend/tests/DriverSignUp.test.js`                                     | `Sign-up saves email and returns to the profile`            |
| US-24.8  | API requires a valid email                                | `backend/tests/driverSignUp.test.js`                                      | `API requires a valid email`                                |
| US-24.10 | Logging service leaves the need open                      | `frontend/tests/MaintenanceNeeds.test.js`                                 | `Logging service leaves the need open`                      |
| US-24.10 | Maintenance user updates a need made from an issue report | `backend/tests/maintenanceNeeds.test.js`                                  | `Maintenance user updates a need made from an issue report` |
| US-24.9  | Add driver pre-fills the user                             | `frontend/tests/UserDetails.test.js`, `frontend/tests/DriverForm.test.js` | `Add driver pre-fills the user`                             |
| US-24.11 | Demo seed gives each team member a demo role              | `backend/tests/seedDemo.test.js`                                          | `Demo seed gives each team member a demo role`              |
| US-24.11 | Demo seed has work waiting for each role                  | `backend/tests/seedDemo.test.js`                                          | `Demo seed has work waiting for each role`                  |
| US-24.11 | Demo fleet has few problems                               | `backend/tests/seedDemo.test.js`                                          | `Demo fleet has few problems`                               |
| US-24.11 | Google sign-in keeps a team member's role                 | `backend/tests/devLogin.test.js`                                          | `Google sign-in keeps a team member's role`                 |

Earlier features' tests that this feature changes get a comment naming the US-24 story: Feature 20's sign-up nav link and phone format, Feature 3's `PUT /api/users/:id` body and FR-017 team admin sign-in, Feature 8's `GET /api/me/requests` (FR-002), and Feature 21's activity card (US-21.2).

---

## Agent implementation request

Copy when asking Cursor to implement this feature (`@` this file):

```text
Implement Feature 24 from @features/feature-24-demo.md on branch `feature/24-demo`.

Follow layer order in @features/framework.md (models → routes → backend tests → frontend → frontend tests).
Map every Gherkin scenario in the Test Coverage Map; run `npm test` before finishing.
If API routes, payloads, schema, or product rules changed per this spec, update @features/reference/api.md, @features/reference/data-model.md, and/or @features/reference/behavior.md in the same PR to match shipped code.
Complete Definition of Done and the merge checklist in @features/framework.md.
Do not implement behavior not in this spec.
```

---

## Definition of Done

- [ ] Backend and frontend implemented per this spec (**FR-001**–**FR-006** satisfied)
- [ ] **Success Criteria (SC-001**–**SC-007)** met
- [ ] All mapped tests pass (`npm test`)
- [ ] Test Coverage Map complete
- [ ] `features/reference/data-model.md` and `ERD.md` updated
- [ ] `features/reference/api.md` updated
- [ ] `features/reference/behavior.md` updated

---

## Out of Scope

- In-app pickup and return instructions for requesters
- Users setting their own default area. Admins set it instead.
