# Feature: cron job

**Feature ID:** 23
**Branch pattern:** `feature/23-cron-job`
**Status:** Draft
**Created:** 2026-11-16
**Input:** Requesters are sent instructions by email the day before the trip.
**Depends on:** Feature 4 [Vehicle Types], Feature 8 [Vehicle Requests], Feature 16 [Emails]

---

## User Stories

### US-23.1: Drivers recieve emails

**As a** driver who is on an approved request.
**I want to** recieve an email the day before my trip with the vehicle type instructions.
**So that** I have all the instructions for picking up, driving, and returning the vehicle.

**Priority:** P1
**Independent test:** Sign up for a trip tomorrow, and recieve an email with the instructions.
**Acceptance scenarios:** see ### US-23.1 under Acceptance Criteria

---
### US-23.2: Send emails for non staff notes

**As a** requester, driver, or area admin.
**I want to** recieve an email when a note is added to a request I am connected to.
**So that** I have all the information I need.

**Priority:** P1
**Independent test:** Create a note on a request. Verify everyone gets an email.
**Acceptance scenarios:** see ### US-23.2 under Acceptance Criteria

---
### US-23.3: See list of sent emails for that request.

**As a** user accessing a request.
**I want to** see a list of emails sent and their subject lines for a request.
**So that** I have all the information I know what has been sent.

**Priority:** P1
**Independent test:** Create a note on a request. Verify the email is added to the list.
**Acceptance scenarios:** see ### US-23.3 under Acceptance Criteria

---

## Requirements

### Functional Requirements

- **FR-001**: When the job runs, each driver on an approved request receives one email. Approved means status `awaiting_vehicle` or `reserved`. The trip starts on the next calendar day in America/Chicago from the moment the job runs. An all-day trip uses its stored date. Running the job again does not send that same email a second time. The server cron runs the command at 4:00 AM America/Chicago. The command does not check the clock.
- **FR-002**: The email is the vehicle type instructions for the vehicles on the trip. For each vehicle type, use the instruction saved for the request's area. When that area has none, use the default (`areaId` null). A type with neither is left out. When nothing is left, no email is sent.
- **FR-003**: `{{trip}}`, `{{pickup_time}}`, `{{return_time}}`, `{{vehicle}}`, `{{driver_first_name}}`, and `{{area_admins}}` are filled from the trip. Each driver gets their own email, delivered to the address on the driver record. The subject is `Reservation <id> instructions: <trip name>`. Replies go to the area admins of the request's area. The sent message is those words as plain text and as the same HTML letter used for other mail. The message is stored on the request with kind `reservation`.
- **FR-004**: A note with `isVisible: true` on a vehicle request emails the requester, every driver on the request, and every area admin of the request's area, except the user who wrote the note. The subject is the request's name (`Trip to <first destination>`, or `Trip with no destinations`). The body is the note text, then a blank line, then the posting user's name and email. Replies go to that email. A staff-only note (`isVisible: false`) does not. A note on an issue report or a maintenance need does not.
- **FR-005**: The request page lists sent emails under the Review card, like an inbox: subject, the first line of the message, and when it was sent. It does not show an Unread or Read tag. It has no field for sending an email.
- **FR-006**: `npm run send-trip-instructions` runs the job. It is not an HTTP route. It sends whenever it is run. The server cron in `docs/cron-job.md` is what runs it at 4:00 AM America/Chicago.
- **FR-007**: A status-change email uses the same letter as instruction and note mail. The subject is `Reservation <id> <status label>: <trip name>`. The body is `Reservation <id> has been set to <status label>.`, a blank line, then the name and email of the user who changed the status. Replies go to that email. The label is the words shown in the app, such as `Awaiting vehicle`.

---

## Assumptions

- America/Chicago is the campus clock.
- The driver's email is the address on the driver record. It may differ from a linked user's Google email.
- This job does not call `sendReservationEmail`. That function remains for its own callers.
- Outbound mail uses the existing SMTP settings (`MAIL_HOST`, `MAIL_FROM`).

## Edge Cases

- The trip starts on another day → no email.
- The request is pending, denied, cancelled, or returned → no email.
- The area has its own instructions and a default exists → the area's instructions are sent.
- A vehicle type has no area instructions and no default → that type is omitted.
- The same instructions were already stored for that driver → they are not sent again.
- A staff-only note → no email.

## Success Criteria

- **SC-001**: Every Gherkin scenario has at least one automated test before merge.
- **SC-002**: When the job runs, a driver on the next Chicago day's approved trip receives the area's vehicle type instructions, or the default when the area has none.
- **SC-003**: A visible request note emails the requester, the drivers, and the area admins, except the user who wrote it. A staff-only note does not.
- **SC-004**: The request page lists the instructions email under Review and has no send box.
- **SC-005**: `npm test` passes.

---

## Data Ownership & Isolation

No data changes.

---

## API Requirements

No new HTTP routes. The job is `npm run send-trip-instructions` (`backend/scripts/send-trip-instructions.mjs`). Note mail is sent from the existing `POST /api/notes`. The list is the existing `GET /api/requests/:requestId/emails`.

## Screen Requirements

### [View: Vehicle Requests ]

- The same as existing.
- Remove the box for sending an email from the request page.
- The sent emails sit underneath the Review card as an inbox list: subject, the first line, and when it was sent. There is no Unread or Read tag.


---

## Key Entities

- The same as specified in other specs.

---

## Data Model Requirements
- No changes

### Associations (in `models/index.js`)

- No new associations

---

## Acceptance Criteria (Gherkin)

### US-23.1: Drivers recieve emails the day before a trip.

#### Scenario: Driver revieves instructions

- **Given** I am a driver on a trip scheduled for tommorrow
- **When** the trip instruction job runs
- **Then** I recieve an email with the vehicle type instructions for my area
- **And** running the job again does not send it a second time

#### Scenario: Default instructions are used when the area has none

- **Given** I am a driver on a trip scheduled for tomorrow, and my area has no instructions for that vehicle type
- **When** the trip instruction job runs
- **Then** I receive the default vehicle type instructions

#### Scenario: A trip on another day is skipped

- **Given** I am a driver on a trip that is not scheduled for tomorrow
- **When** the trip instruction job runs
- **Then** I do not receive an email

---

### US-23.2: Send emails for non staff notes

#### Scenario: A note is added to a request

- **Given** I am a driver, requester, or area admin on a request.
- **When** someone adds a note that is not for staff only.
- **Then** they receive an email with the text of the note, except the user who wrote it

#### Scenario: A staff-only note is not emailed

- **Given** I am a driver, requester, or area admin on a request
- **When** someone adds a staff-only note
- **Then** no email is sent

---

### US-23.3: See list of sent emails for that request.

#### Scenario: See the emails that have been sent on that request.

- **Given** The instructions email has already been sent for a request.
- **When** I go to the request page.
- **Then** I see the instructions list email in the list.

---


## Test Coverage Map

| Story | Scenario | Test file | Test name |
| ----- | -------- | --------- | --------- |
| US-23.1 | Driver revieves instructions | `backend/tests/cronJob.test.js` | `Driver revieves instructions` |
| US-23.1 | Default instructions are used when the area has none | `backend/tests/cronJob.test.js` | `Default instructions are used when the area has none` |
| US-23.1 | A trip on another day is skipped | `backend/tests/cronJob.test.js` | `A trip on another day is skipped` |
| US-23.2 | A note is added to a request | `backend/tests/cronJob.test.js` | `A note is added to a request` |
| US-23.2 | A staff-only note is not emailed | `backend/tests/cronJob.test.js` | `A staff-only note is not emailed` |
| US-23.3 | See the emails that have been sent on that request. | `frontend/tests/CronJob.test.js` | `See the emails that have been sent on that request.` |

## Agent implementation request

Copy when asking Cursor to implement this feature (`@` this file):

```text
Implement Feature 23 from @features/feature-23-cron-job.md on branch `feature/23-cron-job`.

Follow layer order in @features/framework.md (models → routes → backend tests → frontend → frontend tests).
Map every Gherkin scenario in the Test Coverage Map; run `npm test` before finishing.
If API routes, payloads, schema, or product rules changed per this spec, update @features/reference/api.md, @features/reference/data-model.md, and/or @features/reference/behavior.md in the same PR to match shipped code.
Complete Definition of Done and the merge checklist in @features/framework.md.
Do not implement behavior not in this spec.
```

**Reference updates for this feature:** `features/reference/data-model.md`, `features/reference/api.md`, `features/reference/behavior.md`

---

## Definition of Done

- [x] Backend and frontend implemented per this spec (**FR-001**–**FR-006** satisfied)
- [x] **Success Criteria (SC-001**–**SC-005)** met
- [x] All mapped tests pass (`npm test`)
- [x] Test Coverage Map complete
- [x] `features/reference/data-model.md` updated (if schema changed)
- [x] `features/reference/api.md` updated (if API changed)
- [x] `features/reference/behavior.md` updated (if product rules changed)

---

## Out of Scope

- Additional licensing requirements

---

## Delivered to later features


 