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


---

## Assumptions


## Edge Cases


## Success Criteria

- **SC-001**: Every Gherkin scenario has at least one automated test before merge.
- **SC-002**: Signed-in admin or area admin user can select and modify if a driver has a CDL.
- **SC-003**: Signed-in admin user can select and modify if a vehicle type requires a CDL.
- **SC-004**: Signed-in requester can view if a driver has a CDL.
- **SC-005**: `npm test` passes for CDLs API and CDLs view behavior.

---

## Data Ownership & Isolation

No data changes.

---

## API Requirements

No API changes

## Screen Requirements

### [View: Vehicle Requests ]

- The same as existing.
- Remove Emails card for sending emails directly.
- Add the list of sent emails goes underneath the Review card.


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
- **When** 4am hits.
- **Then** I recieve an email with the vehicle type instructions.

---

### US-23.2: Send emails for non staff notes

#### Scenario: A note is added to a request

- **Given** I am a driver, requester, or area admin on a request.
- **When** someone adds a note that is not for staff only.
- **Then** they all receive an email with the text of the note.

---

### US-23.3: See list of sent emails for that request.

#### Scenario: See the emails that have been sent on that request.

- **Given** The instructions email has already been sent for a request.
- **When** I go to the request page.
- **Then** I see the instructions list email in the list.

---


## Test Coverage Map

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

- [] Backend and frontend implemented per this spec (**FR-001**–**FR-002** satisfied)
- [] **Success Criteria (SC-001**–**SC-005)** met
- [] All mapped tests pass (`npm test`)
- [] Test Coverage Map complete
- [] `features/reference/data-model.md` updated (if schema changed)
- [] `features/reference/api.md` updated (if API changed)
- [] `features/reference/behavior.md` updated (if product rules changed)

---

## Out of Scope

- Additional licensing requirements

---

## Delivered to later features


 