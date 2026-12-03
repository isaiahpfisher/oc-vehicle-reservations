# Feature: Emails

**Feature ID:** 16
**Branch pattern:** `feature/16-emails`
**Status:** Draft
**Created:** 2026-11-09
**Input:** Log every reservation email on the request, send status and vehicle-instruction emails to the requester, and let the requester, area admins, and admins write to the requester and that request's area admins. An AWS schedule sends vehicle instructions before the trip.
**Depends on:** [Feature 3 — User Role Management](feature-3-user-role-management.md), [Feature 5 — Vehicle Management](feature-5-vehicles.md), [Feature 8 — Vehicle Requests](feature-8-vehicle-requests.md)

---

## User Stories

### US-16.1: Edit a vehicle's reservation email

**As an** area admin of a vehicle's area
**I want to** edit that vehicle's reservation email
**So that** requesters receive this area's pickup and return instructions

**Priority:** P1
**Independent test:** Open a vehicle in my area, change the reservation email fields, and save
**Acceptance scenarios:** see ### US-16.1 under Acceptance Criteria

### US-16.2: Email the requester when status changes

**As a** requester
**I want** an email when my reservation status changes
**So that** I know the new status without opening the app

**Priority:** P1
**Independent test:** Change a request status and see the status sentence in the requester's email and on the stream
**Acceptance scenarios:** see ### US-16.2 under Acceptance Criteria

### US-16.3: Email vehicle instructions before the trip

**As a** requester
**I want** each reserved vehicle's instructions before the trip starts
**So that** I know where the vehicle is and how to pick it up and return it

**Priority:** P1
**Independent test:** Reserve a vehicle and run the scheduled job at the due time; the requester receives that vehicle's reservation email once
**Acceptance scenarios:** see ### US-16.3 under Acceptance Criteria

### US-16.4: Read and write the email stream

**As a** requester, area admin, or admin who can see a request
**I want to** read the emails sent for that request and send a message to the requester and the area admins of its area
**So that** the conversation stays with the reservation

**Priority:** P1
**Independent test:** Open a request I am allowed to see, read the stream, and send a message the sender does not receive
**Acceptance scenarios:** see ### US-16.4 under Acceptance Criteria

### US-16.5: Mark staff emails read when the requester visits

**As an** admin or area admin
**I want** staff emails to show unread until the requester opens the request
**So that** I can see which messages the requester has not opened

**Priority:** P1
**Independent test:** Send a staff email, open the request as the requester, and see the tag change to read
**Acceptance scenarios:** see ### US-16.5 under Acceptance Criteria

---

## Requirements

### Functional Requirements

- **FR-001**: A reservation is a vehicle request from Feature 8. Wherever an email shows `<id>`, the sent text uses that vehicle request's stored `id`, such as `12`. The characters `<id>` are not sent.
- **FR-002**: Every vehicle has one reservation email. Creating a vehicle creates it. Vehicles that already exist receive an empty one. Make and model are not stored again; a sent email uses the vehicle's current `make` and `model`.
- **FR-003**: The reservation email stores `pickup_instructions`, `parking_space`, `key_pickup`, `return_instructions`, `gas_instructions`, `cleaning_instructions`, `key_return`, and `point_of_contact`. Each value is trimmed. Blank is stored as null.
- **FR-004**: Only an area admin of the vehicle's area may save the reservation email. A system admin who is not an area admin of that area receives `403`. An area admin of a different area receives `403`.
- **FR-005**: When a request's `status` changes, the requester is emailed `Reservation <id> has been set to <status>`. `<id>` is that request's `id` and `<status>` is the new stored status. Request `12` moved to `reserved` sends `Reservation 12 has been set to reserved`. That sentence is the subject and the body. The email is appended to that request's stream.
- **FR-006**: A request with status `reserved` and at least one assigned vehicle gets one reservation email per assigned vehicle, sent to the requester. The body is the vehicle's reservation email, described under Screen Requirements. The subject is `Reservation <id> Pick Up Instructions`, with that request's `id`. Request `12` sends `Reservation 12 Pick Up Instructions`. The body begins with `Reservation <id>` in the same way.
- **FR-007**: The reservation email is due 24 hours before `start_at` in `America/Chicago`. An all-day request is due at 8:00am `America/Chicago` on the calendar day before `start_at`. If the request becomes `reserved` after that time, or the due time has already passed, the email is sent immediately. A request that is not `reserved` when the send runs is skipped. Each vehicle is sent at most once for that assignment.
- **FR-008**: An AWS schedule runs the due-email job. The job is `POST /api/jobs/reservation-emails` with header `x-job-secret` equal to the server secret. A missing or wrong secret returns `401`. Signed-in users cannot run the job.
- **FR-009**: The people who can view and send on a request are the requester, every system admin, and every area admin of the request's area. A custom email is delivered only to the requester and the area admins of the request's area, excluding the sender. System admins are not recipients. Drivers and maintenance users are not people on the request for email.
- **FR-010**: The requester sees the email stream only on requests they created. An area admin sees streams for requests in their areas. A system admin sees every stream. Anyone else receives `403` for the stream and for sending.
- **FR-011**: A person who can see a stream can send one custom email. The body is required and trimmed. Empty or whitespace is `400` `{ "message": "Missing email." }`. Recipients are the requester and the area admins of the request's area, excluding the sender. It is still appended to the stream.
- **FR-012**: The stream lists status emails, reservation emails, and custom emails in the order they were sent.
- **FR-013**: A status email, reservation email, or custom email sent by an admin or area admin starts unread. The requester does not see a read tag. Admins and area admins see **Unread** or **Read**. A custom email sent by the requester has no read tag. A status email caused by the requester has no read tag.
- **FR-014**: When the requester opens their request page, every unread staff email on that request becomes read. An admin or area admin opening the page does not change read state.

---

## Assumptions

- Feature 3 roles, Feature 5 vehicles, and Feature 8 vehicle requests are already on `dev`. This feature does not change their specs. The new vehicle section and the request stream are specified here.
- Campus local time is `America/Chicago`.
- Status words in the email are the stored values: `pending`, `awaiting_vehicle`, `reserved`, `returned`, `cancelled`, `denied`.
- Assigning a vehicle is what sets a request to `reserved` (Feature 8). Only an admin or area admin can assign a vehicle, so a reservation email is staff-caused.
- A reservation email section with a null field omits that heading from the sent body. Make and model are always included.
- Removing a vehicle before its reservation email is sent cancels that send. Assigning it again schedules a new send.
- The AWS schedule is EventBridge (or an equivalent AWS cron) calling the job route. Mail delivery uses the app's configured mail transport. This feature does not specify the mailbox vendor.
- The job secret is server configuration. It is not a user password and it is not returned by any API.

## Edge Cases

- Empty reservation-email fields → saved as null and omitted from the sent body.
- System admin, or area admin of another area, saves a reservation email → `403` `{ "message": "Area admin of this vehicle's area required." }`.
- Request status does not change → no status email.
- Request is cancelled, denied, returned, or otherwise not `reserved` before the reservation email is sent → no reservation email.
- The same assigned vehicle is still `reserved` when the job runs again → no second email.
- Two vehicles on one reserved request → two reservation emails.
- Custom email body empty or whitespace → `400` `{ "message": "Missing email." }`.
- The requester sends a custom email and the request's area has no area admin → the email is stored on the stream and no mail is delivered.
- Requester opens another person's request → `403`, and no read state changes.
- Job secret missing or wrong → `401` `{ "message": "Unauthorized! No job secret provided." }`.
- Maintenance user or a user who is not the requester opens a stream → `403`.

## Success Criteria

- **SC-001**: Every Gherkin scenario has at least one automated test before merge.
- **SC-002**: A requester receives a status email on each status change and one reservation email per reserved vehicle at the due time.
- **SC-003**: A requester, an area admin of the request's area, and a system admin can read that request's stream and send a message to the requester and the area admins of its area, excluding the sender.
- **SC-004**: Staff emails show unread to admins and area admins until the requester opens the request.
- **SC-005**: `npm test` passes for the email API, the scheduled job, and the request and vehicle screens.

---

## Data Ownership & Isolation

| Rule | Requirement |
|------|-------------|
| **Stream read** | `GET /api/requests/:requestId/emails` requires a Bearer token. The requester may read only their own request. An area admin may read requests in their areas. A system admin may read every request. |
| **Stream send** | `POST /api/requests/:requestId/emails` uses the same rule as stream read. The sender is not a recipient. |
| **Reservation email write** | `PUT /api/vehicles/:vehicleId/reservation-email` requires an area admin of that vehicle's area. |
| **Reservation email read** | A system admin or an area admin who can open the vehicle (Feature 5) can read the reservation email. Only the area admin of the vehicle's area can save it. |
| **Job** | `POST /api/jobs/reservation-emails` is not a user route. It requires `x-job-secret`. |
| **Read tags** | Returned only to system admins and area admins. |

---

## Key Entities

- **Reservation email**: the pickup and return instructions stored for one vehicle. Make and model come from the vehicle.
- **Request email**: one sent message on a vehicle request. It is a status notice, a vehicle reservation email, or a custom message.
- **Read state**: unread or read, present only on messages sent by an admin or area admin, and visible only to admins and area admins.

---

## API Requirements

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| `GET` | `/api/vehicles/:vehicleId/reservation-email` | Admin or area admin who can read the vehicle | Fetch the vehicle's reservation email |
| `PUT` | `/api/vehicles/:vehicleId/reservation-email` | Area admin of the vehicle's area | Replace the reservation email fields |
| `GET` | `/api/requests/:requestId/emails` | Requester of that request, area admin of its area, or system admin | List the stream |
| `POST` | `/api/requests/:requestId/emails` | Same as the stream list | Send a custom email to the requester and the area admins of the request's area, excluding the sender |
| `POST` | `/api/jobs/reservation-emails` | `x-job-secret` | Send reservation emails that are due |

`GET /api/requests/:requestId` by the requester also marks that request's unread staff emails read. The request response itself stays the Feature 8 response.

**Reservation email body:**

```json
{
  "pickup_instructions": "Meet at the west door.",
  "parking_space": "Lot C, space 12",
  "key_pickup": "Keys are in the lockbox.",
  "return_instructions": "Return the van to the same space.",
  "gas_instructions": "Refill the tank.",
  "cleaning_instructions": "Remove trash.",
  "key_return": "Put the keys back in the lockbox.",
  "point_of_contact": "Athletics office, 405-555-0100"
}
```

**Reservation email success response** (`200`):

```json
{
  "vehicle_id": 4,
  "pickup_instructions": "Meet at the west door.",
  "parking_space": "Lot C, space 12",
  "key_pickup": "Keys are in the lockbox.",
  "return_instructions": "Return the van to the same space.",
  "gas_instructions": "Refill the tank.",
  "cleaning_instructions": "Remove trash.",
  "key_return": "Put the keys back in the lockbox.",
  "point_of_contact": "Athletics office, 405-555-0100"
}
```

**Custom email request body:**

```json
{
  "body": "The van is ready at Lot C."
}
```

**Stream success response** (`200`): an array of

```json
{
  "id": 9,
  "vehicle_request_id": 12,
  "kind": "status",
  "subject": "Reservation 12 has been set to reserved",
  "body": "Reservation 12 has been set to reserved",
  "sender_user_id": 3,
  "recipient_user_ids": [8],
  "read": "unread",
  "sent_at": "2026-07-14T15:00:00.000Z"
}
```

`kind` is `status`, `reservation`, or `custom`. `read` is `unread` or `read` for a staff message, and `null` when the message has no read tag. Requesters receive the same objects with `read` always `null`.

A sent reservation email body is:

```text
Reservation 12
Toyota Sienna

Instructions for Pickup:
Meet at the west door.

Parking space:
Lot C, space 12

Where to get keys:
Keys are in the lockbox.

Return instructions:
Return the van to the same space.

Gas:
Refill the tank.

Cleaning:
Remove trash.

Where to put keys:
Put the keys back in the lockbox.

Point of Contact during reservation:
Athletics office, 405-555-0100
```

**Error response:** `{ "message": "Human-readable explanation." }` with appropriate HTTP status.
**Not found:** `404`.
**Unauthenticated:** `401`.
**Unauthorized:** `403`.

---

## Screen Requirements

### [View: Edit vehicle] — reservation email section on `vehicleDetails`

The Feature 5 edit vehicle page gains a **Reservation email** section under the existing vehicle fields.

- Fields, in order: **Instructions for Pickup**, **Parking space**, **Where to get keys**, **Return instructions**, **Gas**, **Cleaning**, **Where to put keys**, **Point of Contact during reservation**.
- Make and model stay the vehicle's own fields. They are not edited again in this section.
- An area admin of the vehicle's area can edit the fields and save them with the vehicle's **Save** button.
- A system admin sees the saved values and cannot edit them.
- Empty fields are allowed.

### [View: Request] — email stream on `Request.vue`

The Feature 8 request page gains an **Emails** section.

- The section lists every email on the request: subject, body, and sent time.
- An admin or area admin also sees an **Unread** or **Read** chip on staff emails. The requester does not see those chips. Messages with no read tag have no chip.
- A text field and **Send email** are shown to the requester, an area admin of the request's area, and a system admin.
- **Send email** posts the field value. An empty field shows `Missing email.` and does not send.
- Opening this page as the requester marks the request's unread staff emails read.

**Implementation note:** the reservation email fields live with the vehicle form. The stream and send field live on the request page. The scheduled send has no screen.

---

## Data Model Requirements

### `vehicle_reservation_emails` table

| Field | Type | Rules |
|-------|------|-------|
| `id` | INTEGER PK | Auto-increment |
| `vehicle_id` | INTEGER FK | Required; unique. References `vehicles.id`. |
| `pickup_instructions` | TEXT | Trimmed; null when empty |
| `parking_space` | TEXT | Trimmed; null when empty |
| `key_pickup` | TEXT | Trimmed; null when empty |
| `return_instructions` | TEXT | Trimmed; null when empty |
| `gas_instructions` | TEXT | Trimmed; null when empty |
| `cleaning_instructions` | TEXT | Trimmed; null when empty |
| `key_return` | TEXT | Trimmed; null when empty |
| `point_of_contact` | TEXT | Trimmed; null when empty |
| `createdAt` | DATE | Sequelize timestamps |
| `updatedAt` | DATE | Sequelize timestamps |

### `request_emails` table

| Field | Type | Rules |
|-------|------|-------|
| `id` | INTEGER PK | Auto-increment |
| `vehicle_request_id` | INTEGER FK | Required. References `vehicle_requests.id`. |
| `vehicle_id` | INTEGER FK | Null except for a reservation email. References `vehicles.id`. |
| `kind` | ENUM | `status`, `reservation`, `custom` |
| `subject` | TEXT | Required |
| `body` | TEXT | Required |
| `sender_user_id` | INTEGER FK | Null only when the scheduled job sends and the assigning user is unknown. References `users.id`. |
| `tracks_read` | BOOLEAN | `true` when an admin or area admin caused the email |
| `read_at` | DATE | Null while unread. Set when the requester opens the request. Null when `tracks_read` is false. |
| `sent_at` | DATE | Required |
| `createdAt` | DATE | Sequelize timestamps |
| `updatedAt` | DATE | Sequelize timestamps |

One reservation row per request and vehicle assignment. A unique `(vehicle_request_id, vehicle_id, kind)` for `kind = reservation` enforces the single send.

### `request_email_recipients` table

| Field | Type | Rules |
|-------|------|-------|
| `id` | INTEGER PK | Auto-increment |
| `request_email_id` | INTEGER FK | Required. References `request_emails.id`. |
| `user_id` | INTEGER FK | Required. References `users.id`. |
| `createdAt` | DATE | Sequelize timestamps |
| `updatedAt` | DATE | Sequelize timestamps |

Unique on (`request_email_id`, `user_id`).

### Associations (in `models/index.js`)

- A vehicle has one reservation email. A reservation email belongs to one vehicle.
- A vehicle request has many request emails. A request email belongs to one vehicle request.
- A request email has many recipients. A recipient belongs to one user.
- A request email optionally belongs to one sender user and optionally belongs to one vehicle.

---

## Acceptance Criteria (Gherkin)

### US-16.1 — Edit a vehicle's reservation email

#### Scenario: Area admin sees the Reservation email section

- **Given** I am signed in as an area admin of a vehicle's area
- **When** I open that vehicle
- **Then** I see **Reservation email** with **Instructions for Pickup**, **Parking space**, **Where to get keys**, **Return instructions**, **Gas**, **Cleaning**, **Where to put keys**, and **Point of Contact during reservation**

#### Scenario: Area admin saves a reservation email

- **Given** I am signed in as an area admin of a vehicle's area
- **When** I save a parking space of `Lot C, space 12` and a point of contact of `Athletics office`
- **Then** the API returns `200` with those values
- **And** the other reservation email fields are null

#### Scenario: Area admin saves blank reservation email fields

- **Given** I am signed in as an area admin of a vehicle's area
- **When** I save the reservation email with every field empty
- **Then** the API returns `200` and every reservation email field is null

#### Scenario: System admin cannot save a reservation email

- **Given** I am signed in as a system admin and I am not an area admin of the vehicle's area
- **When** I request `PUT /api/vehicles/4/reservation-email` with a valid body
- **Then** the API returns `403` with `{ message: "Area admin of this vehicle's area required." }`

#### Scenario: Area admin cannot save another area's reservation email

- **Given** I am signed in as an area admin of an area other than the vehicle's area
- **When** I request `PUT /api/vehicles/4/reservation-email` with a valid body
- **Then** the API returns `403` with `{ message: "Area admin of this vehicle's area required." }`

### US-16.2 — Email the requester when status changes

#### Scenario: Status change emails the requester

- **Given** I am signed in as an admin and request `12` belongs to requester `8`
- **When** the status changes to `reserved`
- **Then** requester `8` is emailed with subject and body `Reservation 12 has been set to reserved`

#### Scenario: Status email is on the stream

- **Given** a status email was sent for request `12`
- **When** an admin requests `GET /api/requests/12/emails`
- **Then** the stream includes that status email

#### Scenario: Admin status email starts unread

- **Given** an admin changed request `12` to `reserved`
- **When** an admin reads the stream
- **Then** that status email has read state `unread`

#### Scenario: Requester status change has no read tag

- **Given** the requester changed their own request's status
- **When** an admin reads the stream
- **Then** that status email has read state `null`

### US-16.3 — Email vehicle instructions before the trip

#### Scenario: Scheduled job sends the reservation email 24 hours before the trip

- **Given** request `12` is `reserved` with a Toyota Sienna whose reservation email has a parking space of `Lot C, space 12`
- **And** `start_at` is 3:00pm `America/Chicago` on a dated day
- **When** the job runs at 3:00pm `America/Chicago` the day before
- **Then** the requester is emailed with subject `Reservation 12 Pick Up Instructions`
- **And** the body contains `Toyota Sienna` and `Lot C, space 12`

#### Scenario: All-day reservation email is sent at 8:00am the day before

- **Given** request `12` is `reserved`, all-day, and starts on a dated day
- **When** the job runs at 8:00am `America/Chicago` on the day before that date
- **Then** the requester receives the vehicle's reservation email

#### Scenario: Reservation email is sent immediately inside 24 hours

- **Given** a request becomes `reserved` with a vehicle and `start_at` is less than 24 hours away
- **When** the assignment is saved
- **Then** the requester is emailed that vehicle's reservation email without waiting for the next day

#### Scenario: Scheduled job does not send before the email is due

- **Given** a reserved request is due tomorrow at 3:00pm `America/Chicago`
- **When** the job runs today at 2:00pm `America/Chicago`
- **Then** no reservation email is sent

#### Scenario: Cancelled request does not receive the reservation email

- **Given** a reserved request is cancelled before its reservation email is sent
- **When** the job runs after the original due time
- **Then** no reservation email is sent

#### Scenario: Reservation email is sent once per vehicle

- **Given** a reserved vehicle's reservation email was already sent
- **When** the job runs again
- **Then** that vehicle is not emailed again

#### Scenario: Two vehicles send two reservation emails

- **Given** a reserved request has two vehicles
- **When** their reservation emails are due
- **Then** the requester receives one email for each vehicle

#### Scenario: Unauthenticated caller cannot run the reservation email job

- **Given** I do not have the job secret
- **When** I request `POST /api/jobs/reservation-emails`
- **Then** the API returns `401` with `{ message: "Unauthorized! No job secret provided." }`

### US-16.4 — Read and write the email stream

#### Scenario: Requester sees the email stream on their request

- **Given** I am signed in as the requester of request `12` and that request has an email
- **When** I open the request
- **Then** I see that email in **Emails**

#### Scenario: Requester does not see another requester's email stream

- **Given** I am signed in as a requester who did not create request `12`
- **When** I request `GET /api/requests/12/emails`
- **Then** the API returns `403`

#### Scenario: Area admin sees the email stream for a request in their area

- **Given** I am signed in as an area admin of request `12`'s area
- **When** I open that request
- **Then** I see its email stream

#### Scenario: Area admin does not see a stream outside their area

- **Given** I am signed in as an area admin of an area other than request `12`'s area
- **And** I am not the requester and I am not a system admin
- **When** I request `GET /api/requests/12/emails`
- **Then** the API returns `403`

#### Scenario: Admin sees every email stream

- **Given** I am signed in as a system admin
- **When** I request `GET /api/requests/12/emails`
- **Then** the API returns `200` with that request's emails

#### Scenario: Requester sends a custom email to the other people on the ticket

- **Given** I am signed in as the requester of request `12`
- **And** an area admin of that request's area and a system admin can both see the request
- **When** I send `The van is ready at Lot C.`
- **Then** the API returns `201`
- **And** the area admin is a recipient
- **And** the system admin is not a recipient
- **And** I am not a recipient
- **And** the stream shows that body

#### Scenario: Admin does not receive their own custom email

- **Given** I am signed in as a system admin
- **When** I send a custom email on request `12`
- **Then** my user id is not in `recipient_user_ids`
- **And** no system admin is a recipient
- **And** the requester is a recipient

#### Scenario: Custom email with an empty body is rejected

- **Given** I can see request `12`'s stream
- **When** I send a body of ` `
- **Then** the API returns `400` with `{ message: "Missing email." }`

#### Scenario: Maintenance user cannot view the email stream

- **Given** I am signed in as maintenance and I am not the requester
- **When** I request `GET /api/requests/12/emails`
- **Then** the API returns `403`

### US-16.5 — Mark staff emails read when the requester visits

#### Scenario: Admin sees Unread on a new staff message

- **Given** an admin sent a custom email on request `12`
- **When** an admin views the stream
- **Then** that email shows **Unread**

#### Scenario: Requester does not see a read tag

- **Given** an unread staff email is on my request
- **When** I open the request as the requester
- **Then** I do not see **Unread** or **Read**

#### Scenario: Requester opening the request marks staff messages read

- **Given** request `12` has an unread staff email
- **When** the requester opens that request
- **Then** an admin reading the stream sees **Read**

#### Scenario: Area admin opening the request does not mark messages read

- **Given** request `12` has an unread staff email
- **When** an area admin of that request's area opens the request
- **Then** the email stays **Unread**

---

## Test Coverage Map

| Story | Scenario | Test file | Test name |
|-------|----------|-----------|-----------|
| US-16.1 | Area admin sees the Reservation email section | `frontend/tests/Emails.test.js` | `Area admin sees the Reservation email section` |
| US-16.1 | Area admin saves a reservation email | `backend/tests/emails.test.js` | `Area admin saves a reservation email` |
| US-16.1 | Area admin saves a reservation email | `frontend/tests/Emails.test.js` | `Area admin saves a reservation email` |
| US-16.1 | Area admin saves blank reservation email fields | `backend/tests/emails.test.js` | `Area admin saves blank reservation email fields` |
| US-16.1 | System admin cannot save a reservation email | `backend/tests/emails.test.js` | `System admin cannot save a reservation email` |
| US-16.1 | Area admin cannot save another area's reservation email | `backend/tests/emails.test.js` | `Area admin cannot save another area's reservation email` |
| US-16.2 | Status change emails the requester | `backend/tests/emails.test.js` | `Status change emails the requester` |
| US-16.2 | Status email is on the stream | `backend/tests/emails.test.js` | `Status email is on the stream` |
| US-16.2 | Status email is on the stream | `frontend/tests/Emails.test.js` | `Status email is on the stream` |
| US-16.2 | Admin status email starts unread | `backend/tests/emails.test.js` | `Admin status email starts unread` |
| US-16.2 | Requester status change has no read tag | `backend/tests/emails.test.js` | `Requester status change has no read tag` |
| US-16.3 | Scheduled job sends the reservation email 24 hours before the trip | `backend/tests/emails.test.js` | `Scheduled job sends the reservation email 24 hours before the trip` |
| US-16.3 | All-day reservation email is sent at 8:00am the day before | `backend/tests/emails.test.js` | `All-day reservation email is sent at 8:00am the day before` |
| US-16.3 | Reservation email is sent immediately inside 24 hours | `backend/tests/emails.test.js` | `Reservation email is sent immediately inside 24 hours` |
| US-16.3 | Scheduled job does not send before the email is due | `backend/tests/emails.test.js` | `Scheduled job does not send before the email is due` |
| US-16.3 | Cancelled request does not receive the reservation email | `backend/tests/emails.test.js` | `Cancelled request does not receive the reservation email` |
| US-16.3 | Reservation email is sent once per vehicle | `backend/tests/emails.test.js` | `Reservation email is sent once per vehicle` |
| US-16.3 | Two vehicles send two reservation emails | `backend/tests/emails.test.js` | `Two vehicles send two reservation emails` |
| US-16.3 | Unauthenticated caller cannot run the reservation email job | `backend/tests/emails.test.js` | `Unauthenticated caller cannot run the reservation email job` |
| US-16.4 | Requester sees the email stream on their request | `frontend/tests/Emails.test.js` | `Requester sees the email stream on their request` |
| US-16.4 | Requester does not see another requester's email stream | `backend/tests/emails.test.js` | `Requester does not see another requester's email stream` |
| US-16.4 | Area admin sees the email stream for a request in their area | `frontend/tests/Emails.test.js` | `Area admin sees the email stream for a request in their area` |
| US-16.4 | Area admin does not see a stream outside their area | `backend/tests/emails.test.js` | `Area admin does not see a stream outside their area` |
| US-16.4 | Admin sees every email stream | `backend/tests/emails.test.js` | `Admin sees every email stream` |
| US-16.4 | Requester sends a custom email to the other people on the ticket | `backend/tests/emails.test.js` | `Requester sends a custom email to the other people on the ticket` |
| US-16.4 | Requester sends a custom email to the other people on the ticket | `frontend/tests/Emails.test.js` | `Requester sends a custom email to the other people on the ticket` |
| US-16.4 | Admin does not receive their own custom email | `backend/tests/emails.test.js` | `Admin does not receive their own custom email` |
| US-16.4 | Custom email with an empty body is rejected | `backend/tests/emails.test.js` | `Custom email with an empty body is rejected` |
| US-16.4 | Custom email with an empty body is rejected | `frontend/tests/Emails.test.js` | `Custom email with an empty body is rejected` |
| US-16.4 | Maintenance user cannot view the email stream | `backend/tests/emails.test.js` | `Maintenance user cannot view the email stream` |
| US-16.5 | Admin sees Unread on a new staff message | `frontend/tests/Emails.test.js` | `Admin sees Unread on a new staff message` |
| US-16.5 | Requester does not see a read tag | `frontend/tests/Emails.test.js` | `Requester does not see a read tag` |
| US-16.5 | Requester opening the request marks staff messages read | `backend/tests/emails.test.js` | `Requester opening the request marks staff messages read` |
| US-16.5 | Requester opening the request marks staff messages read | `frontend/tests/Emails.test.js` | `Requester opening the request marks staff messages read` |
| US-16.5 | Area admin opening the request does not mark messages read | `backend/tests/emails.test.js` | `Area admin opening the request does not mark messages read` |

---

## Agent implementation request

Copy when asking Cursor to implement this feature (`@` this file):

```text
Implement Feature 16 from @features/feature-16-emails.md on branch `feature/16-emails`.

Follow layer order in @features/framework.md (models → routes → backend tests → frontend → frontend tests).
Map every Gherkin scenario in the Test Coverage Map; run `npm test` before finishing.
If API routes, payloads, schema, or product rules changed per this spec, update @features/reference/api.md, @features/reference/data-model.md, and/or @features/reference/behavior.md in the same PR to match shipped code.
Complete Definition of Done and the merge checklist in @features/framework.md.
Do not implement behavior not in this spec.
```

**Reference updates for this feature:** `features/reference/data-model.md`, `features/reference/api.md`, `features/reference/behavior.md`

---

## Definition of Done

- [ ] Backend and frontend implemented per this spec (**FR-001**–**FR-014** satisfied)
- [ ] **Success Criteria (SC-001**–**SC-005)** met
- [ ] All mapped tests pass (`npm test`)
- [ ] Test Coverage Map complete
- [ ] `features/reference/data-model.md` updated (if schema changed)
- [ ] `features/reference/api.md` updated (if API changed)
- [ ] `features/reference/behavior.md` updated (if product rules changed)

---

## Out of Scope

- Choosing an email vendor. The app needs a configured mail transport; this feature does not name one.
- Drivers and maintenance users reading or receiving the stream.
- Notes and `include_in_email` from the notes feature.
- Editing Feature 5 or Feature 8 spec files. Those screens gain the reservation email section and the stream through this feature.

---

## Delivered to later features

- A request email stream with status, reservation, and custom messages.
- A per-vehicle reservation email used as the pre-trip instructions.
