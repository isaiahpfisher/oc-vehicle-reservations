# Data Model Reference

**Status:** Feature 2 adds `areas`. Feature 3 adds `roles`; the starter-kit course tables and `users.role` are removed. Feature 4 adds `vehicleTypes`. Feature 5 adds `vehicles`. Feature 6 adds `destinations`. Feature 7 adds `drivers`. Feature 8 adds `vehicle_requests` and its stop, driver, and vehicle tables. Feature 9 adds `mileage_logs`. Feature 10 adds `issue_reports`. Feature 11 adds `maintenance_needs`. Feature 12 adds `service_types`. Feature 22 adds `vehicleTypes.requires_CDL` and `drivers.has_CDL`. Feature 24 adds `users.default_area_id`. Sequelize creates `id`, `createdAt`, and `updatedAt`, and stores attributes in snake_case columns (`underscored: true`). Those two CDL columns keep the capitals in the spec (`requires_CDL`, `has_CDL`).

## `users`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `firstName` | STRING | Required. Replaced from the Google token on every login. No API changes it. |
| `lastName` | STRING | Required. Replaced from the Google token on every login. No API changes it. |
| `email` | STRING | Required, unique. Google login stores the lowercased token email. No API changes it. |
| `defaultAreaId` (`default_area_id`) | INTEGER | Optional. References `areas.id`. Set only by admins (`PUT /api/users/:id`). Set to null when the area is deleted. (Feature 24) |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

Users are only created by Google sign-in (`POST /api/login`).

## `sessions`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `token` | STRING | Required. App JWT returned to the client. |
| `email` | STRING | Required |
| `expirationDate` | DATE | Required. Creation time plus 24 hours. |
| `userId` | INTEGER | Required. References `users.id`. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

## `areas`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `name` | STRING | Required, trimmed, unique, max 255 |
| `logo` | TEXT | Required. Trimmed. Empty string when no logo. A non-empty value is an `http` or `https` URL. An uploaded logo is the public Supabase URL for `area-logos/{AREA_LOGO_PREFIX}/{id}/{filename}` (Feature 17). Production prefix is `prod`. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

## `roles`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `userId` (`user_id`) | INTEGER | Required. References `users.id`. |
| `areaId` (`area_id`) | INTEGER | Required for `area_admin`, `null` otherwise. References `areas.id`. |
| `role` | STRING(20) | Required. One of `admin`, `area_admin`, `maintenance`. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

Unique on (`user_id`, `role`, `area_id`). Every user also has requester permissions without a row.

## `vehicleTypes`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `name` | STRING | Required, trimmed, unique without regard to case, max 255 |
| `identifier` | ENUM | Required. Exactly `VIN` or `Serial` |
| `requiresCDL` (`requires_CDL`) | BOOLEAN | Required. Default `false`. Only boolean `true` is stored as true; null and any other value are stored as `false` (Feature 22) |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

## `vehicle_type_instructions` (Feature 15)

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `vehicleTypeId` (`vehicle_type_id`) | INTEGER | Required. References `vehicleTypes.id`. Unique together with `areaId` |
| `areaId` (`area_id`) | INTEGER | Null is the default for that vehicle type. Set is that area's override. References `areas.id` |
| `content` | TEXT | Required. Trimmed instruction message |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

JSON keys are `vehicleTypeId`, `areaId`, and `content`. A response also includes `vehicleType` `{ id, name }` and `area` `{ id, name }` or `null`.

## `vehicles`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `areaId` (`area_id`) | INTEGER | Required. References `areas.id`. Deleting an area that still has vehicles is rejected. |
| `vehicleTypeId` (`vehicle_type_id`) | INTEGER | Required. References `vehicleTypes.id`. Deleting a vehicle type that still has vehicles is rejected. |
| `universityId` (`university_id`) | STRING | Required, trimmed, unique, max 255 |
| `make` | STRING | Required, trimmed, max 255 |
| `model` | STRING | Required, trimmed, max 255 |
| `year` | INTEGER | Required. Integer from 1950 through the current year + 1 |
| `identifier` | STRING | Required, trimmed, unique, max 255. Exactly 17 characters when the vehicle type's identifier is `VIN` |
| `purchasedAt` (`purchased_at`) | DATEONLY | Required. `yyyy-mm-dd` from `1950-01-01` through today |
| `color` | STRING | Required, trimmed, max 255 |
| `passengerCapacity` (`passenger_capacity`) | INTEGER | Required. Integer from 1 through 300 |
| `licensePlate` (`license_plate`) | STRING | Null when blank. Unique when not null. Max 8 |
| `licensePlateExpirationDate` (`license_plate_expiration_date`) | DATEONLY | Null when blank. `yyyy-mm-dd` when set. No minimum date |
| `status` | ENUM | Required. `active` or `retired` |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

JSON keys are the camelCase names above.

## `drivers`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `userId` (`user_id`) | INTEGER | Null when there is no linked user. References `users.id`. Unique when not null. Set to null when the user is deleted. |
| `firstName` (`first_name`) | STRING | Required, trimmed, max 255 |
| `lastName` (`last_name`) | STRING | Required, trimmed, max 255 |
| `email` | STRING | Required, trimmed, lowercased, max 255. Not unique. Where trip emails to the driver go |
| `phoneNumber` (`phone_number`) | STRING | Required, trimmed, unique. Format `xxx-xxx-xxxx` |
| `licenseState` (`license_state`) | STRING | Required. A state abbreviation (the 50 states and `DC`) |
| `licenseExpirationDate` (`license_expiration_date`) | DATEONLY | Required. `yyyy-mm-dd`. Past dates are allowed |
| `approvedAt` (`approved_at`) | DATE | Set by the server. The time the driver became `approved`; null while any other status |
| `status` | ENUM | Required. `pending`, `approved`, `denied`, `revoked`, or `former`. Defaults to `pending` |
| `hasCDL` (`has_CDL`) | BOOLEAN | Required. Default `false`. Only boolean `true` is stored as true; null and any other value are stored as `false` (Feature 22) |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

JSON keys are the camelCase names above.

## `service_types`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `name` | STRING | Required, trimmed, unique ignoring case, max 255 |
| `service_frequency_days` | INTEGER | Null when omitted. Positive whole number when present. At least one frequency is required. |
| `service_frequency_miles` | INTEGER | Null when omitted. Positive whole number when present. At least one frequency is required. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

The JSON body uses `service_frequency_days` and `service_frequency_miles`.

## `destinations`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `name` | STRING | Required, trimmed, max 255. Not unique. |
| `address_line_1` | STRING | Required, trimmed, max 255 |
| `address_line_2` | STRING | Trimmed. Null when empty. Max 255 |
| `city` | STRING | Required, trimmed, max 255 |
| `state` | STRING | Required, trimmed, max 255 |
| `zip_code` | STRING | Trimmed. Null when empty. Max 255 |
| `is_saved` | BOOLEAN | Required. `true` means available. `false` means not available. |
| `miles_from_campus` | INTEGER | Null when empty. Whole number of 0 or more when present. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

The JSON body uses `address_line_1`, `address_line_2`, `zip_code`, `is_saved`, and `miles_from_campus`. There is no `area_id`.

## `mileage_logs`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `vehicle_id` | INTEGER | Required. References `vehicles.id`. |
| `user_id` | INTEGER | Required. The user who added the reading. Set from the session. References `users.id`. |
| `odometer_reading` | INTEGER | Required. Whole number of 0 or more. |
| `recorded_at` | DATEONLY | Required. Calendar date `YYYY-MM-DD`. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

JSON keys are `vehicleId`, `userId`, `odometerReading`, and `recordedAt`.

## `issue_reports`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `vehicle_id` | INTEGER | Required. Existing vehicle. |
| `vehicle_request_id` | INTEGER | Null when omitted. Existing vehicle request when present. |
| `author_id` | INTEGER | Required. Set from the signed-in user. Not taken from the body. |
| `assignee_id` | INTEGER | Null when omitted. Existing user when present. |
| `type` | ENUM | `low_gas`, `dirty`, `maintenance`, or `other` |
| `description` | TEXT | Required, trimmed. Whitespace-only is rejected. |
| `status` | ENUM | `pending`, `resolved`, `cancelled`, or `moved_to_maintenance` (Feature 14) |
| `resolved_at` | DATEONLY | Required when `status` is `resolved` or `moved_to_maintenance`. Null otherwise. |
| `created_at` | DATE | Sequelize timestamp |
| `updated_at` | DATE | Sequelize timestamp |

JSON keys are camelCase: `vehicleId`, `vehicleRequestId`, `authorId`, `assigneeId`, `resolvedAt`, `createdAt`, `updatedAt`.

## `service_logs`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `user_id` | INTEGER | Required. Existing user with the maintenance role, chosen on the form. References `users.id`. |
| `vehicle_id` | INTEGER | Required. Existing vehicle. References `vehicles.id`. |
| `service_type_id` | INTEGER | Required. Existing service type. References `service_types.id`. |
| `mileage_log_id` | INTEGER | Required. The mileage log created for this service. References `mileage_logs.id`. |
| `maintenance_need_id` | INTEGER | Optional. References `maintenance_needs.id` for the same vehicle. Null when the service has no maintenance need. |
| `serviced_at` | DATEONLY | Required. `YYYY-MM-DD`, not after today. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

JSON keys are camelCase: `userId`, `vehicleId`, `serviceTypeId`, `mileageLogId`, `maintenanceNeedId`, `servicedAt`. Create and update send `miles` (the odometer reading) instead of `mileageLogId`.

## `vehicle_requests` (Feature 8)

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `userId` (`user_id`) | INTEGER | Required. References `users.id`. Set from the session. |
| `areaId` (`area_id`) | INTEGER | Required. References `areas.id`. |
| `purpose` | TEXT | Required, trimmed |
| `startAt` / `endAt` (`start_at` / `end_at`) | DATE | Required. `endAt >= startAt`. All-day trips are stored at UTC midnight. |
| `allDay` (`all_day`) | BOOLEAN | Default `false` |
| `numberOfPeople` (`number_of_people`) | INTEGER | Required, non-negative |
| `estimatedMiles` (`estimated_miles`) | INTEGER | Nullable: `null` when the trip couldn't be estimated (FR-007). Recalculated when destinations change, or on any edit while `null`. |
| `approverId` (`approver_id`) | INTEGER | Optional. References `users.id`. |
| `approvedAt` (`approved_at`) | DATE | Optional |
| `status` | ENUM | `pending`, `awaiting_vehicle`, `reserved`, `returned`, `cancelled`, `denied`. Default `pending`. |

## `vehicle_request_destinations` / `vehicle_request_drivers` / `vehicle_request_vehicles` (Feature 8)

| Table | Columns | Rules |
| ----- | ------- | ----- |
| `vehicle_request_destinations` | `vehicleRequestId`, `destinationId`, `stopOrder` (`stop_order`) | One row per stop, 1-based order. A destination may repeat, but not twice in a row. |
| `vehicle_request_drivers` | `vehicleRequestId`, `driverId` | Unique on (`driver_id`, `vehicle_request_id`) |
| `vehicle_request_vehicles` | `vehicleRequestId`, `vehicleId` | Unique on (`vehicle_request_id`, `vehicle_id`) |

Deleting a request cascades to its stops, drivers, and vehicles (requests are never deleted by the API; only `npm run seed` clears them).

Requests restrict deleting the user who made them and the area, destinations, drivers, and vehicles they use (`onDelete: RESTRICT`). Deleting an approver sets `approverId` to `null`.

## `maintenance_needs`

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `issue_report_id` | INTEGER | Optional, unique. References `issue_reports.id`. Null unless the author is an admin or area admin. |
| `author_id` | INTEGER | Required. References `users.id`. Set from the signed-in user. |
| `vehicle_id` | INTEGER | Required. References `vehicles.id`. |
| `assignee_id` | INTEGER | Optional. References `users.id`. When set, that user must have the maintenance role. |
| `title` | STRING(50) | Required. Trimmed. |
| `description` | TEXT | Optional |
| `out_of_service` | BOOLEAN | Required |
| `priority` | ENUM | Required. `High`, `Medium`, `Low`, or `None` |
| `status` | ENUM | Required. `Open`, `In Progress`, `Completed`, or `Canceled` |
| `resolved_at` | DATEONLY | Optional. `yyyy-mm-dd` from `1950-01-01` through today. Stored null when status is `Open` or `In Progress`. Stored as today when status is `Completed` or `Canceled` and no date was sent. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

## `notes` (Feature 14)

| Column | Type | Rules |
| ------ | ---- | ----- |
| `id` | INTEGER | Primary key, auto-increment |
| `vehicle_request_id` | INTEGER | Optional. References `vehicle_requests.id`. Deleting the request deletes its notes. |
| `issue_report_id` | INTEGER | Optional. References `issue_reports.id`. Deleting the report deletes its notes. |
| `maintenance_need_id` | INTEGER | Optional. References `maintenance_needs.id`. Deleting the need deletes its notes. |
| `author_id` | INTEGER | Required. References `users.id`. Set from the signed-in user. |
| `content` | TEXT | Required. Markup and control characters stripped, then trimmed. Never empty. |
| `is_visible` | BOOLEAN | Required, default `true`. `false` hides the note from users without admin, area admin, or maintenance. |
| `include_in_email` | BOOLEAN | Required, default `false`. Feature 16 does not use it. |
| `createdAt` | DATE | Sequelize timestamp |
| `updatedAt` | DATE | Sequelize timestamp |

Exactly one of the three parent ids is set (enforced by the API).

## Associations

- A user has many sessions. A session belongs to one user. Deleting the user deletes their sessions.
- A user has many roles. A role belongs to one user. Deleting the user deletes their roles.
- An area has many roles. A role optionally belongs to one area. Deleting the area deletes its roles.
- An area has many users as their default area. A user optionally belongs to one default area. Deleting the area sets their default area to null (Feature 24).
- An area has many vehicles. A vehicle belongs to one area. The area cannot be deleted while it still has vehicles.
- A vehicle type has many vehicles. A vehicle belongs to one vehicle type. The vehicle type cannot be deleted while it still has vehicles.
- A vehicle type has many vehicle type instructions. An instruction belongs to one vehicle type. The vehicle type cannot be deleted while it still has instructions.
- An area has many vehicle type instructions. An instruction optionally belongs to one area. The area cannot be deleted while it still has instructions.
- A user has zero or one driver. A driver optionally belongs to one user. Deleting the user keeps the driver with no linked user.
- Service types have no associations.
- A destination has many request stops (Feature 8). It can't be deleted while a request uses it.
- A vehicle has many mileage logs. A mileage log belongs to one vehicle. The vehicle cannot be deleted while it still has mileage logs.
- A user has many mileage logs. A mileage log belongs to one user. The user cannot be deleted while they still have mileage logs.
- A vehicle has many issue reports. An issue report belongs to one vehicle. The vehicle cannot be deleted while it still has issue reports.
- A vehicle request has many issue reports. An issue report optionally belongs to one vehicle request. Deleting the vehicle request keeps the issue report with no linked request.
- A user has many issue reports as author. An issue report belongs to one author. The author cannot be deleted while they still have issue reports.
- A user has many issue reports as assignee. An issue report optionally belongs to one assignee. Deleting the assignee keeps the issue report with no assignee.
- A user has many service logs. A service log belongs to one user. The user cannot be deleted while a service log names them.
- A vehicle has many service logs. A service log belongs to one vehicle. The vehicle cannot be deleted while it still has service logs.
- A service type has many service logs. A service log belongs to one service type. The service type cannot be deleted while a service log uses it.
- A mileage log has many service logs. A service log belongs to one mileage log. The mileage log cannot be deleted while a service log uses it. Deleting the service log keeps the mileage log.
- A maintenance need has many service logs. A service log optionally belongs to one maintenance need for the same vehicle. The maintenance need cannot be deleted while a service log uses it.
- An issue report has at most one maintenance need. A maintenance need optionally belongs to one issue report. Deleting the issue report keeps the maintenance need with no linked report.
- A user has many maintenance needs as author. A maintenance need belongs to one author. The author cannot be deleted while they still have maintenance needs.
- A user has many maintenance needs as assignee. A maintenance need optionally belongs to one assignee. Deleting the assignee keeps the maintenance need with no assignee.
- A vehicle has many maintenance needs. A maintenance need belongs to one vehicle. The vehicle cannot be deleted while it still has maintenance needs.
- A vehicle request, issue report, or maintenance need has many notes. A note belongs to exactly one of them. Deleting the parent deletes its notes.
- A user has many notes as author. A note belongs to one author. The author cannot be deleted while they still have notes.

## `vehicle_reservation_emails` (Feature 16)

One row per vehicle. Created with the vehicle. Text is trimmed; blank is null.

| Column | Type | Notes |
| --- | --- | --- |
| `vehicle_id` | INTEGER | Required, unique, FK → vehicles. Deleting the vehicle deletes this row. |
| `pickup_instructions` | TEXT | Nullable |
| `parking_space` | TEXT | Nullable |
| `key_pickup` | TEXT | Nullable |
| `return_instructions` | TEXT | Nullable |
| `gas_instructions` | TEXT | Nullable |
| `cleaning_instructions` | TEXT | Nullable |
| `key_return` | TEXT | Nullable |
| `point_of_contact` | TEXT | Nullable |
| `createdAt` / `updatedAt` | DATE | Sequelize timestamps |

## `request_emails` (Feature 16)

One row per email on a request's stream. `kind` is `status`, `reservation`, or `custom`.

| Column | Type | Notes |
| --- | --- | --- |
| `vehicle_request_id` | INTEGER | Required, FK → vehicle requests |
| `vehicle_id` | INTEGER | Nullable, FK → vehicles. Set for a reservation email. |
| `assignment_id` | INTEGER | Nullable, unique. The assignment a reservation email was sent for. Not a foreign key, so removing the assignment keeps the stream row. |
| `kind` | ENUM | `status`, `reservation`, `custom` |
| `subject` | TEXT | Required |
| `body` | TEXT | Required |
| `sender_user_id` | INTEGER | Nullable, FK → users |
| `tracks_read` | BOOLEAN | Required. True for a staff-caused email. |
| `read_at` | DATE | Nullable. Set when the requester opens the request. |
| `sent_at` | DATE | Required |
| `createdAt` / `updatedAt` | DATE | Sequelize timestamps |

## `request_email_recipients` (Feature 16)

| Column | Type | Notes |
| --- | --- | --- |
| `request_email_id` | INTEGER | Required, FK → request emails. Deleting the email deletes these rows. |
| `user_id` | INTEGER | Required, FK → users. Unique with `request_email_id`. |

- A vehicle has one reservation email. Deleting the vehicle deletes it.
- A vehicle request has many request emails. A request email belongs to one request.
- A request email has many recipients. A recipient belongs to one email and one user.
