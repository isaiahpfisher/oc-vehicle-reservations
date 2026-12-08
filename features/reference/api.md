# API Reference

**Status:** Feature 1 auth, Feature 2 area routes, Feature 3 user and role routes, Feature 4 vehicle type routes, Feature 5 vehicle routes, Feature 6 destination routes, Feature 7 driver routes, Feature 8 vehicle request routes, Feature 9 mileage log routes, Feature 10 issue report routes, Feature 11 maintenance need routes, and Feature 12 service type routes are in force, with Feature 18 vehicle status and Feature 22 CDL fields added to existing responses; the starter-kit course routes are removed. Mount path defaults to `/api` (see `backend/server.js`).

## Authentication

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `POST` | `/api/login` | No | `200` with `email`, `firstName`, `lastName`, `userId`, `roles`, `defaultAreaId` (Feature 24), and session `token`. Body is `{ "googleCredentials": "<google id token>" }`. |
| `POST` | `/api/logout` | Bearer | `200`. Deletes the session row for that token. |
| `POST` | `/api/dev-login` | No (development only) | Same `200` payload as `/api/login`. Body `{ "email", "password" }` for an existing user; the password is `DEV_LOGIN_PASSWORD` (default `password`). `404` unless `DEV_LOGIN=true` and `NODE_ENV` is not `production`; wrong password or unknown email → `401` `{ "message": "Bad Credentials." }`. |

Login verifies the Google ID token and reads `email`, `given_name`, and `family_name` from it. The email domain must be `oc.edu` or a subdomain such as `eagles.oc.edu`. A new email creates a user (the only way users are created). An existing email is reused, the stored first and last name are replaced from the token, and an unexpired session is reused.

| Condition | Status | Body |
| --------- | ------ | ---- |
| Google token missing or unverifiable, or name missing | `401` | `{ "message": "Bad Credentials." }` |
| Verified email domain is not `oc.edu` or a subdomain of it | `401` | `{ "message": "Non OC email used." }` |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Bearer token missing from `sessions` or expired | `401` | `{ "message": "Unauthorized! Invalid or expired token." }` |

## Role middleware

Exported from `backend/app/authorization/authorization.js`. Admins pass every role check.

| Middleware | Passes | Otherwise |
| ---------- | ------ | --------- |
| `authenticate` | Valid session; sets `req.user = { id, roles: [{ id, role, areaId }] }` | `401` (messages above) |
| `authenticateAdmin` | `admin` | `403` `{ "message": "Admin role required." }` |
| `authenticateMaintenance` | `maintenance` or `admin` | `403` `{ "message": "Maintenance role required." }` |
| `authenticateAreaAdmin` | `area_admin` of any area, or `admin` | `403` `{ "message": "Area admin role required." }` |
| `authorizeRoles(...roles)` | Any listed role, or `admin` | `403`. One listed role uses its role message (`Admin role required.`, `Area admin role required.`, or `Maintenance role required.`). `authorizeRoles("admin", "area_admin")` uses `{ "message": "Admin or area admin role required." }`. Any other combination uses `{ "message": "One of these roles is required: <roles>." }`. |

`canAccessArea(req.user, areaId)` is true for admins and area admins of that area; area-scoped controllers use it.

## Users

User payload: `{ id, firstName, lastName, email, createdAt, defaultAreaId, roles: [{ id, role, areaId, area: { id, name } | null }] }`. `defaultAreaId` is the area new requests start in, or `null` (Feature 24).

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/users` | Admin | `200` array of users, sorted by last then first name. |
| `GET` | `/api/users/:id` | Self or admin | `200` with that user, plus `driver`: `{ status, licenseState, licenseExpirationDate, phoneNumber }` for the linked driver, or `null`. Another user (non-admin) → `404`. |
| `PUT` | `/api/users/:id` | Admin | `200` with the user. Body `{ "roles": [{ "role": "maintenance" }, { "role": "area_admin", "areaId": 2 }] }` replaces all roles; `{ "defaultAreaId": 2 }` (or `null` to clear) sets the default area (Feature 24). Either or both, in one transaction. Name and email in the body are ignored. |
| `DELETE` | `/api/users/:id` | Admin | `204` with no body. Deletes the user's sessions and roles. A linked driver is kept with `userId` set to `null`. A user who wrote notes is `400` `{ "message": "User has notes and can't be deleted." }` (Feature 14). |

| Condition | Status | Body |
| --------- | ------ | ---- |
| Non-numeric `:id` | `400` | `{ "message": "Invalid user id." }` |
| Unknown `:id` | `404` | `{ "message": "User with id=<id> not found." }` |
| Neither `roles` nor `defaultAreaId` in the body | `400` | `{ "message": "Nothing to update." }` |
| `defaultAreaId` not `null` or an existing area's id | `400` | `{ "message": "Invalid default area." }` |
| `roles` not an array | `400` | `{ "message": "Roles must be an array." }` |
| Role not `admin` / `area_admin` / `maintenance` | `400` | `{ "message": "Invalid role." }` |
| `area_admin` without a valid `areaId` | `400` | `{ "message": "Area admin role requires a valid area." }` |
| Admin `PUT` on self without `admin` | `400` | `{ "message": "You cannot remove your own admin role." }` |
| Admin `DELETE` on self | `400` | `{ "message": "You cannot delete your own account." }` |

## Areas

`GET` routes accept any signed-in user (other features list areas); creating, editing, and deleting areas is admin-only (Feature 3 US-3.6).

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/areas` | Bearer | `200` array of areas, ordered by `name`. |
| `GET` | `/api/areas/:areaId` | Bearer | `200` with one area. |
| `POST` | `/api/areas` | Admin | `201` with the created area. `multipart/form-data` fields are `name` and an optional `logo` file. The file is stored in the public Supabase bucket `area-logos` at `{AREA_LOGO_PREFIX}/{areaId}/{filename}`. Each developer sets their own `AREA_LOGO_PREFIX`. Production uses `prod`. `logo` is that public https URL. No file stores `logo: ""`. A JSON body is still accepted: `{ "name": "Athletics", "logo": "https://example.com/logo.png" }`. Omitted JSON `logo` is `""`. |
| `PUT` | `/api/areas/:areaId` | Admin | `200` with the updated area. Multipart `logo` file replaces the logo and deletes the previous object for that area id. `removeLogo=true` with no file clears it and deletes that area's objects. Omitting both keeps the stored URL. A JSON field omitted from the body keeps its stored value. |
| `DELETE` | `/api/areas/:areaId` | Admin | `200`. The area row is removed, along with every `area_admin` role for it and the objects under `area-logos/{AREA_LOGO_PREFIX}/{areaId}/`. An area that still has vehicles is `400`. |

Success body: `{ "id", "name", "logo", "createdAt", "updatedAt" }`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Non-admin `POST`, `PUT`, or `DELETE` | `403` | `{ "message": "Admin role required." }` |
| Missing or whitespace-only `name` | `400` | `{ "message": "Missing name." }` |
| `name` longer than 255 characters after trim | `400` | `{ "message": "Name too long." }` |
| `name` matches another area | `400` | `{ "message": "Name already taken." }` |
| Non-empty `logo` is not an `http` or `https` URL | `400` | `{ "message": "Invalid logo URL." }` |
| Logo file is not `.png`, `.jpg`, `.jpeg`, or `.webp` | `400` | `{ "message": "Unsupported file type." }` |
| Logo file is over 2 MB | `400` | `{ "message": "File must be under 2 MB." }` |
| Supabase upload fails | `500` | `{ "message": "Failed to upload logo." }` The area row is saved and its logo is unchanged. |
| `areaId` is not an integer | `400` | `{ "message": "Invalid area id." }` |
| Area id does not exist | `404` | `{ "message": "Area with id=… not found." }` |
| Area still has vehicles | `400` | `{ "message": "Area has vehicles. Delete vehicles or reassign them to a different area first." }` |

## Vehicle types

Creating, editing, and deleting vehicle types requires `admin`. Reading them also allows `area_admin` so the vehicle form can list types (Feature 5). A signed-in user with neither role still gets `403` `{ "message": "Admin role required." }`.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/vehicle-types` | Admin or area admin | `200` array of vehicle types, ordered by `name`. |
| `GET` | `/api/vehicle-types/:vehicleTypeId` | Admin or area admin | `200` with one vehicle type. |
| `POST` | `/api/vehicle-types` | Admin | `201` with the created vehicle type. Body is `{ "name": "Bus", "identifier": "VIN", "requiresCDL": true }`. `requiresCDL` may be omitted. |
| `PUT` | `/api/vehicle-types/:vehicleTypeId` | Admin | `200` with the updated vehicle type. A field omitted from the body keeps its stored value. |
| `DELETE` | `/api/vehicle-types/:vehicleTypeId` | Admin | `200`. The vehicle type row is removed. A type that still has vehicles is `400`. |

Success body: `{ "id", "name", "identifier", "requiresCDL", "createdAt", "updatedAt" }`. `requiresCDL` is boolean. Only JSON `true` is stored as true. Omitted on create, `null`, and any other value are stored as `false`. Omitted on update keeps the stored value (Feature 22).

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin` | `403` | `{ "message": "Admin role required." }` |
| Missing or whitespace-only `name` | `400` | `{ "message": "Missing name." }` |
| `name` longer than 255 characters after trim | `400` | `{ "message": "Name too long." }` |
| `name` matches another vehicle type, ignoring case | `400` | `{ "message": "Name already taken." }` |
| Missing `identifier` | `400` | `{ "message": "Missing identifier." }` |
| `identifier` is not `VIN` or `Serial` | `400` | `{ "message": "Unknown identifier." }` |
| `vehicleTypeId` is not an integer | `400` | `{ "message": "Invalid vehicle type id." }` |
| Vehicle type id does not exist | `404` | `{ "message": "Vehicle type with id=… not found." }` |
| Vehicle type still has vehicles | `400` | `{ "message": "Vehicle type has vehicles. Delete vehicles or reassign them to a different vehicle type first." }` |

## Vehicle type instructions

Every route requires a Bearer token and `admin` or `area_admin` (`authorizeRoles("admin", "area_admin")`). Admins pass that check. An admin reads and writes every row, including defaults (`areaId` null). An area admin reads and writes only rows whose `areaId` is an area they administer.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/vehicle-type-instructions` | Admin or area admin | `200` array. Admins receive every instruction. Area admins receive instructions for areas they administer. Ordered by vehicle type name, then area name. |
| `GET` | `/api/vehicle-type-instructions/:vehicleTypeInstructionId` | Admin or area admin | `200` with one instruction. An area admin asking for a default or another area's instruction is `403`. |
| `POST` | `/api/vehicle-type-instructions` | Admin or area admin | `201` with the created instruction. An admin may omit `areaId` to save the default. An area admin must send an `areaId` they administer. |
| `PUT` | `/api/vehicle-type-instructions/:vehicleTypeInstructionId` | Admin or area admin | `200` with the updated instruction. Body is the same shape as create. |
| `DELETE` | `/api/vehicle-type-instructions/:vehicleTypeInstructionId` | Admin or area admin | `200` `{ "message": "Vehicle type instruction deleted successfully." }`. |

Create body: `{ "vehicleTypeId": 1, "areaId": null, "content": "Park in the designated lot. Keys are in the office." }`. `content` is trimmed before save.

Success body: `{ "id", "vehicleTypeId", "areaId", "content", "vehicleType", "area", "createdAt", "updatedAt" }`. `vehicleType` is `{ "id", "name" }`. `area` is `{ "id", "name" }` or `null`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin` or `area_admin` | `403` | `{ "message": "Admin or area admin role required." }` |
| Area admin acts outside their areas, or on a default | `403` | `{ "message": "Forbidden." }` |
| Missing `vehicleTypeId` | `400` | `{ "message": "Missing vehicle type." }` |
| `vehicleTypeId` is not an integer | `400` | `{ "message": "Invalid vehicle type id." }` |
| Vehicle type id does not exist | `404` | `{ "message": "Vehicle type not found." }` |
| Area admin omits `areaId` | `400` | `{ "message": "Missing area." }` |
| `areaId` is not an integer | `400` | `{ "message": "Invalid area id." }` |
| Area id does not exist | `404` | `{ "message": "Area not found." }` |
| Missing or whitespace-only `content` | `400` | `{ "message": "Missing instruction message." }` |
| `content` has a `{{name}}` that isn't one of the variables (`trip`, `pickup_time`, `return_time`, `vehicle`, `driver_first_name`, `area_admins`) | `400` | `{ "message": "Unknown variable {{name}}." }` (the first one) |
| Same vehicle type and area already has an instruction | `400` | `{ "message": "An instruction for this vehicle type and area already exists." }` |
| `:vehicleTypeInstructionId` is not an integer | `400` | `{ "message": "Invalid vehicle type instruction id." }` |
| Instruction id does not exist | `404` | `{ "message": "Vehicle type instruction with id=… not found." }` |

## Vehicles

Every vehicle route requires a Bearer token. `GET` allows `admin`, `area_admin`, or `maintenance`. Writes require `admin` or `area_admin`. Admins pass. Area admins only see and change vehicles in areas they administer. Maintenance can read every vehicle and cannot change one. JSON keys are camelCase.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/vehicles` | Admin, area admin, or maintenance | `200` array. Admins and maintenance users receive every vehicle. Area admins receive vehicles whose `areaId` is one of their areas. Ordered by make, then model. Each vehicle includes `vehicleType` (`{ id, name }`) and `condition` (Feature 18, below). |
| `GET` | `/api/vehicles/:vehicleId` | Admin, area admin, or maintenance | `200` with one vehicle, its `vehicleType`, `condition`, and `upcomingTrips`. An area admin asking for another area's vehicle is `403`. Maintenance may read any vehicle. |
| `POST` | `/api/vehicles` | Admin or area admin | `201` with the created vehicle. An area admin can only set `areaId` to an area they administer. |
| `PUT` | `/api/vehicles/:vehicleId` | Admin or area admin | `200` with the updated vehicle. A field omitted from the body keeps its stored value. An area admin cannot edit a vehicle outside their areas, or move one into an area they do not administer. |
| `DELETE` | `/api/vehicles/:vehicleId` | Admin or area admin | `200`. The vehicle row is removed. An area admin cannot delete a vehicle outside their areas. |

**Vehicle `condition` (Feature 18).** Worked out on every read; nothing is stored.

| Field | Shape |
| ----- | ----- |
| `status` | The first that applies: `retired`, `out_of_service`, `service_overdue`, `plate_expired`, `service_due_soon`, `plate_expiring` (good through its date, but expiring within 30 days), `available` (FR-002) |
| `reasons` | Every reason that applies, in that order: `[{ status, message }]`, e.g. `{ "status": "service_overdue", "message": "Oil Change is overdue by 1,000 mi." }` |
| `mileage` | `{ miles, reading, tripMiles, tripCount, unknownTripCount }`. `reading` is the latest mileage log `{ odometerReading, recordedAt }` or `null` (then the vehicle starts at 0). Trips are ended, not cancelled or denied, and started after the reading's date (FR-003) |
| `services` | One per service type, by name: `{ serviceType: { id, name, frequencyDays, frequencyMiles }, lastServicedAt, lastServiceMiles, dueDate, dueMiles, daysLeft, milesLeft, state }`. `state` is `overdue`, `due_soon` (500 mi / 14 days or fewer), `ok`, or `never_due` (no frequency) (FR-004) |
| `outOfServiceNeeds` | Open or In Progress maintenance needs marked out of service: `[{ id, title, status, priority }]` |

`upcomingTrips` (single vehicle only): `pending`, `awaiting_vehicle`, or `reserved` requests with this vehicle whose trip hasn't ended, soonest first: `[{ id, purpose, startAt, endAt, allDay, status, area: { id, name } }]`.

Create body: `{ "areaId", "vehicleTypeId", "universityId", "make", "model", "year", "identifier", "purchasedAt", "color", "passengerCapacity", "licensePlate", "licensePlateExpirationDate", "status" }`. A blank license plate or expiration date is stored as `null`. The same keys are accepted with underscores (`area_id`, `purchased_at`).

Success body: `{ "id", "areaId", "vehicleTypeId", "universityId", "make", "model", "year", "identifier", "purchasedAt", "color", "passengerCapacity", "licensePlate", "licensePlateExpirationDate", "status", "createdAt", "updatedAt" }`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin`, `area_admin`, or `maintenance` on `GET`, or without `admin` or `area_admin` on a write | `403` | `{ "message": "Admin or area admin role required." }` |
| Area admin acts on another area | `403` | `{ "message": "Not authorized for the specified area." }` |
| Missing or whitespace-only required text | `400` | `{ "message": "Missing university id." }` (and the same shape for make, model, identifier, and color) |
| Missing area, vehicle type, year, purchase date, passenger capacity, or status | `400` | `{ "message": "Missing area id." }` and the matching message for that field |
| Unknown area or vehicle type | `400` | `{ "message": "Area does not exist." }` or `{ "message": "Vehicle type does not exist." }` |
| Text longer than 255 characters | `400` | `{ "message": "University id too long." }` (make, model, and color use the same shape) |
| Serial identifier longer than 255 characters | `400` | `{ "message": "Serial number too long." }` |
| VIN identifier not exactly 17 characters | `400` | `{ "message": "VIN must be 17 characters." }` |
| Duplicate university id, identifier, or license plate | `400` | `{ "message": "University id already taken." }` (identifier and license plate use the same shape) |
| Year is not an integer, or is outside 1950 through next year | `400` | `{ "message": "Year must be an integer." }` or `{ "message": "Year must be between 1950 and the year after this year." }` |
| Passenger capacity is not an integer, or is outside 1 through 300 | `400` | `{ "message": "Passenger capacity must be an integer." }` or `{ "message": "Passenger capacity must be between 1 and 300." }` |
| Purchase date is not numerical, not `yyyy-mm-dd`, or outside 1950-01-01 through today | `400` | `{ "message": "Purchase date must be a numerical date." }`, `{ "message": "Purchase date must be in format 'yyyy-mm-dd'." }`, or `{ "message": "Purchase date must be between 1950 and the current date." }` |
| Expiration date is not numerical or not `yyyy-mm-dd` | `400` | `{ "message": "License plate expiration date must be a numerical date." }` or `{ "message": "License plate expiration date must be in format 'yyyy-mm-dd'." }` |
| License plate longer than 8 characters | `400` | `{ "message": "License plate too long." }` |
| Status is not `active` or `retired` | `400` | `{ "message": "Invalid status." }` |
| `:vehicleId` is not an integer | `400` | `{ "message": "Invalid vehicle id." }` |
| Vehicle id does not exist | `404` | `{ "message": "Vehicle with id=… not found." }` |

## Drivers

Every route requires a Bearer token. Every route except `GET /api/drivers/selectable` also requires `admin` or `area_admin` (`authorizeRoles("admin", "area_admin")`). Admins pass that check. Drivers are global: an area admin can read and change every driver.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/drivers` | Admin or area admin | `200` array of drivers, ordered by last name, then first name. |
| `GET` | `/api/drivers/selectable` | Bearer | `200` array of `{ id, firstName, lastName, hasCDL }` for `approved` drivers whose license expires today or later, ordered the same way. `?through=yyyy-mm-dd` (the trip's last day, Feature 24) also leaves out licenses that expire before that day; a past date counts as today. Not a real date → `400` `{ "message": "Invalid date." }`. |
| `GET` | `/api/drivers/available-users` | Admin or area admin | `200` array of `{ id, firstName, lastName, email }` for users with no driver, ordered by last name, then first name. `?driverId=` also includes that driver's linked user. |
| `GET` | `/api/drivers/:driverId` | Admin or area admin | `200` with one driver. |
| `POST` | `/api/drivers` | Admin or area admin | `201` with the created driver. |
| `PUT` | `/api/drivers/:driverId` | Admin or area admin | `200` with the updated driver. A field omitted from the body keeps its stored value. A blank `userId` unlinks the user. |
| `DELETE` | `/api/drivers/:driverId` | Admin or area admin | `200` `{ "message": "Driver deleted successfully." }`. `400` while a vehicle request uses the driver (Feature 8). |

Create body: `{ "userId", "firstName", "lastName", "email", "phoneNumber", "licenseState", "licenseExpirationDate", "status", "hasCDL" }`. The same keys except `hasCDL` are accepted with underscores (`user_id`, `first_name`). `userId` is optional. A blank `status` is saved as `pending`. `hasCDL` is boolean. Only JSON `true` is stored as true. Omitted on create, `null`, and any other value are stored as `false`. Omitted on update keeps the stored value (Feature 22).

`approvedAt` is set by the server and ignored in request bodies: the current time when `status` becomes `approved`, and `null` when it changes to anything else.

Success body: `{ "id", "userId", "firstName", "lastName", "email", "phoneNumber", "licenseState", "licenseExpirationDate", "status", "hasCDL", "approvedAt", "createdAt", "updatedAt" }`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin` or `area_admin` | `403` | `{ "message": "Admin or area admin role required." }` |
| Unknown or non-integer `userId` | `400` | `{ "message": "User does not exist." }` |
| `userId` linked to another driver | `400` | `{ "message": "User is already linked to a driver." }` |
| `phoneNumber` used by another driver | `400` | `{ "message": "Phone number already taken." }` |
| Missing or whitespace-only first name, last name, email, phone number, license state, or expiration date | `400` | `{ "message": "Missing first name." }` and the matching message for that field |
| First or last name longer than 255 characters after trim | `400` | `{ "message": "First name too long." }` or `{ "message": "Last name too long." }` |
| Email not like `name@domain.tld` | `400` | `{ "message": "Email must be a valid email address." }` |
| Email longer than 255 characters after trim | `400` | `{ "message": "Email too long." }` |
| Phone number not in format `xxx-xxx-xxxx` | `400` | `{ "message": "Phone number must be in format 'xxx-xxx-xxxx'." }` |
| License state is not a state abbreviation | `400` | `{ "message": "Invalid license state." }` |
| Expiration date is not a real `yyyy-mm-dd` date | `400` | `{ "message": "License expiration date must be in format 'yyyy-mm-dd'." }` |
| Status is not `pending`, `approved`, `denied`, `revoked`, or `former` | `400` | `{ "message": "Invalid status." }` |
| `:driverId` or `?driverId=` is not an integer | `400` | `{ "message": "Invalid driver id." }` |
| Driver id does not exist | `404` | `{ "message": "Driver with id=… not found." }` |

## Driver sign-up (Feature 20)

Any signed-in user. These routes do not require a role. `userId`, `status`, and `approvedAt` in the body are ignored. Feature 7's `/api/drivers` routes stay limited to admin and area admin.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/me/driver` | Bearer | `200` with the signed-in user's driver. `404` `{ "message": "No driver record." }` when they have none. |
| `POST` | `/api/me/driver` | Bearer | `201` with the created driver. `status` is `pending` and `approvedAt` is null. |
| `PUT` | `/api/me/driver` | Bearer | `200` with the updated driver. A field omitted from the body keeps its stored value. `status` and `approvedAt` stay as stored. |

Body: `{ "firstName", "lastName", "email", "phoneNumber", "licenseState", "licenseExpirationDate" }`. The same keys are accepted with underscores (`first_name`, `last_name`, `phone_number`, `license_state`, `license_expiration_date`). The email is stored lowercased. A 10-digit phone number in any common format (`(405) 425-1234`, `405.425.1234`, `+1 405 425 1234`) is stored as `xxx-xxx-xxxx` (Feature 24).

Success body: `{ "id", "userId", "firstName", "lastName", "email", "phoneNumber", "licenseState", "licenseExpirationDate", "status", "approvedAt", "createdAt", "updatedAt" }`. `userId` is the signed-in user.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Missing or whitespace-only first name, last name, email, phone number, license state, or expiration date | `400` | `{ "message": "Missing first name." }` and the matching message for that field |
| Email not a valid address, or longer than 255 characters | `400` | `{ "message": "Email must be a valid email address." }` or `{ "message": "Email too long." }` |
| First or last name longer than 255 characters after trim | `400` | `{ "message": "First name too long." }` or `{ "message": "Last name too long." }` |
| Phone number not 10 digits (after formatting) | `400` | `{ "message": "Phone number must be in format 'xxx-xxx-xxxx'." }` |
| Phone number used by another driver | `400` | `{ "message": "Phone number already taken." }` |
| License state is not a state abbreviation | `400` | `{ "message": "Invalid license state." }` |
| Expiration date is not a real `yyyy-mm-dd` date | `400` | `{ "message": "License expiration date must be in format 'yyyy-mm-dd'." }` |
| The user already has a driver | `400` | `{ "message": "User is already linked to a driver." }` |
| `GET` or `PUT` when the user has no driver | `404` | `{ "message": "No driver record." }` |

## Service types

Every route requires a Bearer token and `admin`, `area_admin`, or `maintenance` (`authorizeRoles("admin", "area_admin", "maintenance")`). Admins pass that check.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/service-types` | Admin, area admin, or maintenance | `200` array of service types, ordered by `name`. |
| `GET` | `/api/service-types/:serviceTypeId` | Admin, area admin, or maintenance | `200` with one service type. |
| `POST` | `/api/service-types` | Admin, area admin, or maintenance | `201` with the created service type. Body is `{ "name": "Oil Change", "service_frequency_days": 500, "service_frequency_miles": 5000 }`. Either frequency may be `null`. `name` is trimmed before save. |
| `PUT` | `/api/service-types/:serviceTypeId` | Admin, area admin, or maintenance | `200` with the updated service type. Body is the same shape as create. |
| `DELETE` | `/api/service-types/:serviceTypeId` | Admin, area admin, or maintenance | `200`. The service type row is removed. A service type used by a service log is `400` `{ "message": "Service type is used by a service log and can't be deleted." }`. |

Success body: `{ "id", "name", "service_frequency_days", "service_frequency_miles", "createdAt", "updatedAt" }`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin`, `area_admin`, or `maintenance` | `403` | `{ "message": "One of these roles is required: admin, area_admin, maintenance." }` |
| Missing or whitespace-only `name` | `400` | `{ "message": "Missing name." }` |
| `name` longer than 255 characters after trim | `400` | `{ "message": "Name too long." }` |
| `name` matches another service type, ignoring case | `400` | `{ "message": "Name already taken." }` |
| Both frequencies omitted or blank | `400` | `{ "message": "Missing service_frequency_days or service_frequency_miles." }` |
| A provided frequency is not a positive whole number | `400` | `{ "message": "Invalid service_frequency_days." }` or `{ "message": "Invalid service_frequency_miles." }` |
| `serviceTypeId` is not an integer | `400` | `{ "message": "Invalid service type id." }` |
| Service type id does not exist | `404` | `{ "message": "Service type with id=… not found." }` |

## Destinations

Every route requires a Bearer token and `admin` or `area_admin` (`authorizeRoles("admin", "area_admin")`). Admins pass that check. Destinations are global: the body has no `area_id`, and an area admin can read and change every destination.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/destinations` | Admin or area admin | `200` array of destinations, ordered by `name`. |
| `GET` | `/api/destinations/:destinationId` | Admin or area admin | `200` with one destination. |
| `POST` | `/api/destinations` | Admin or area admin | `201` with the created destination. Body is `{ "name": "Pops", "address_line_1": "660 OK-66", "address_line_2": null, "city": "Arcadia", "state": "OK", "zip_code": "73007", "is_saved": true, "miles_from_campus": 22 }`. |
| `PUT` | `/api/destinations/:destinationId` | Admin or area admin | `200` with the updated destination. Body is the same shape as create. Required fields must be sent again. |
| `DELETE` | `/api/destinations/:destinationId` | Admin or area admin | `200` `{ "message": "Destination deleted successfully." }`. The destination row is removed. |

Success body: `{ "id", "name", "address_line_1", "address_line_2", "city", "state", "zip_code", "is_saved", "miles_from_campus", "createdAt", "updatedAt" }`.

`name`, `address_line_1`, `city`, and `state` are trimmed and required. `address_line_2` and `zip_code` are trimmed and stored as `null` when blank. Names are not unique. `is_saved` must be boolean `true` (available) or `false` (not available). `miles_from_campus` is `null` when omitted or blank, or a whole number of 0 or more.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin` or `area_admin` | `403` | `{ "message": "Admin or area admin role required." }` |
| Missing or whitespace-only `name` | `400` | `{ "message": "Missing name." }` |
| Missing or whitespace-only `address_line_1` | `400` | `{ "message": "Missing address line 1." }` |
| Missing or whitespace-only `city` | `400` | `{ "message": "Missing city." }` |
| Missing or whitespace-only `state` | `400` | `{ "message": "Missing state." }` |
| `name` longer than 255 characters after trim | `400` | `{ "message": "Name too long." }` |
| `address_line_1` longer than 255 characters after trim | `400` | `{ "message": "Address line 1 too long." }` |
| `address_line_2` longer than 255 characters after trim | `400` | `{ "message": "Address line 2 too long." }` |
| `city` longer than 255 characters after trim | `400` | `{ "message": "City too long." }` |
| `state` longer than 255 characters after trim | `400` | `{ "message": "State too long." }` |
| `zip_code` longer than 255 characters after trim | `400` | `{ "message": "ZIP code too long." }` |
| `is_saved` missing | `400` | `{ "message": "Missing is_saved." }` |
| `is_saved` is not boolean `true` or `false` | `400` | `{ "message": "is_saved must be true or false." }` |
| `miles_from_campus` is negative or not a whole number | `400` | `{ "message": "Miles from campus must be a whole number of 0 or more." }` |
| `destinationId` is not an integer | `400` | `{ "message": "Invalid destination id." }` |
| Destination id does not exist | `404` | `{ "message": "Destination with id=… not found." }` |

## Issue reports

Every route requires a Bearer token. Role checks are in the controller. A missing or invalid session is `401` `{ "message": "Unauthorized." }`. A signed-in user who is not allowed is `403` `{ "message": "Forbidden." }`.

`authorId` is the signed-in user on create and is ignored in the body. It does not change on update. `vehicleRequestId` and `assigneeId` are optional and may be `null`. An `assigneeId` must be an admin, a maintenance user, or an area admin of the vehicle's area, otherwise `400` `{ "message": "Assignee must be an admin, an area admin for this vehicle, or a maintenance user." }` (Feature 14, US-14.6). `type` is `low_gas`, `dirty`, `maintenance`, or `other`. `status` is `pending`, `resolved`, `cancelled`, or `moved_to_maintenance` (Feature 14: closed because the work moved to a maintenance need). `resolvedAt` is `YYYY-MM-DD` when status is `resolved` or `moved_to_maintenance`, and must be omitted or `null` otherwise. `description` is trimmed.

`GET /api/issue-reports` with no query returns every report for an admin and area-scoped reports for an area admin, newest id first. Another signed-in user receives `403`. `?userId=` returns reports whose `authorId` is that user. An admin may request any user. An area admin's results stay inside their areas. Any other signed-in user may request only their own id. `?vehicleId=` returns reports for that vehicle. An admin may request any vehicle. An area admin may request it only when the vehicle is in an area they administer. Both query filters apply together. A missing report is `404`, not `403`. The author may `GET` their own report. `PUT` and `DELETE` do not allow an author who is not an admin or area admin for that vehicle's area.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/issue-reports` | Bearer | `200` array. Admin: every report. Area admin: reports whose vehicle is in an area they administer. |
| `GET` | `/api/issue-reports?userId=` | Bearer | `200` array of that author's reports, still limited by the caller's role. |
| `GET` | `/api/issue-reports?vehicleId=` | Bearer | `200` array for that vehicle when the caller may see it. |
| `GET` | `/api/issue-reports/assignees?vehicleId=` | Admin or area admin (`authorizeRoles`, so `401` is `{ "message": "Unauthorized! No token provided." }`) | `200` array of `{ "id", "firstName", "lastName", "roles" }`: admins, maintenance users, and area admins of that vehicle's area, sorted by last name. `roles` lists the qualifying roles. Bad id → `400` `{ "message": "Invalid vehicle id." }`; missing vehicle → `404` `{ "message": "Vehicle not found." }`. (Feature 14, US-14.6) |
| `GET` | `/api/issue-reports/:issueReportId` | Bearer | `200` with one issue report. Admin, area admin for that vehicle's area, or the author. |
| `POST` | `/api/issue-reports` | Bearer | `201` with the created issue report. Any signed-in user. |
| `PUT` | `/api/issue-reports/:issueReportId` | Bearer | `200` with the updated issue report. Admin, or area admin for the report's current vehicle and the vehicle in the body. |
| `DELETE` | `/api/issue-reports/:issueReportId` | Bearer | `200` `{ "message": "Issue report deleted successfully." }`. |

Success body: `{ "id", "vehicleId", "vehicleRequestId", "authorId", "assigneeId", "type", "description", "status", "resolvedAt", "author", "assignee", "vehicle", "vehicleRequest", "createdAt", "updatedAt" }`. `author` and `assignee` are `{ "id", "firstName", "lastName" }` or `null`. `vehicle` is `{ "id", "universityId", "areaId" }` (`areaId` added by Feature 14, US-14.6). `vehicleRequest` is `{ "id", "purpose" }` or `null`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token, or the session is missing or expired | `401` | `{ "message": "Unauthorized." }` |
| Signed-in user is not allowed to read or change that report | `403` | `{ "message": "Forbidden." }` |
| Missing `vehicleId` | `400` | `{ "message": "Missing vehicle." }` |
| Missing `type` | `400` | `{ "message": "Missing type." }` |
| `type` is not one of the allowed values | `400` | `{ "message": "Invalid type." }` |
| Missing or whitespace-only `description` | `400` | `{ "message": "Missing description." }` |
| Missing `status` | `400` | `{ "message": "Missing status." }` |
| `status` is not one of the allowed values | `400` | `{ "message": "Invalid status." }` |
| `status` is `resolved` or `moved_to_maintenance` and `resolvedAt` is missing | `400` | `{ "message": "Missing resolved date." }` |
| `resolvedAt` is not a real `YYYY-MM-DD` date | `400` | `{ "message": "Invalid resolved date." }` |
| `resolvedAt` is sent when `status` is not `resolved` or `moved_to_maintenance` | `400` | `{ "message": "Resolved date must be empty." }` |
| `vehicleId` does not exist | `404` | `{ "message": "Vehicle not found." }` |
| `vehicleRequestId` does not exist | `404` | `{ "message": "Vehicle request not found." }` |
| `assigneeId` does not exist | `404` | `{ "message": "Assignee not found." }` |
| `userId` query is not an integer | `400` | `{ "message": "Invalid user id." }` |
| `userId` query does not match a user, for an admin or area admin | `404` | `{ "message": "User not found." }` |
| `vehicleId` query is not an integer | `400` | `{ "message": "Invalid vehicle id." }` |
| `vehicleId` query does not match a vehicle | `404` | `{ "message": "Vehicle not found." }` |
| `:issueReportId` is not an integer | `400` | `{ "message": "Invalid issue report id." }` |
| Issue report id does not exist | `404` | `{ "message": "Issue report with id=… not found." }` |

## Mileage logs

Every route requires a Bearer token (`authenticate`). An admin or a maintenance user may read and change mileage logs for any vehicle. An area admin may do that only when the vehicle belongs to an area they administer. Any other signed-in user receives `403` `{ "message": "Forbidden." }`. A missing session is `401` `{ "message": "Unauthorized." }`.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/mileage-logs?vehicleId=:vehicleId` | Admin, maintenance, or area admin for that vehicle | `200` array of that vehicle's mileage logs, newest recorded date first. |
| `GET` | `/api/mileage-logs/:mileageLogId` | Admin, maintenance, or area admin for that vehicle | `200` with one mileage log. |
| `POST` | `/api/mileage-logs` | Admin, maintenance, or area admin for that vehicle | `201` with the created mileage log. Body is `{ "vehicleId": 3, "odometerReading": 12050, "recordedAt": "2026-10-23" }`. |
| `PUT` | `/api/mileage-logs/:mileageLogId` | Admin, maintenance, or area admin for that vehicle | `200` with the updated mileage log. `vehicleId` must be the log's current vehicle. |
| `DELETE` | `/api/mileage-logs/:mileageLogId` | Admin, maintenance, or area admin for that vehicle | `200` `{ "message": "Mileage log deleted successfully." }`. |

Success body: `{ "id", "vehicleId", "userId", "odometerReading", "recordedAt", "user": { "id", "firstName", "lastName" }, "vehicle": { "id", "universityId" }, "createdAt", "updatedAt" }`. `userId` is the signed-in user on create and is ignored in the body. An update does not change `userId`. `recordedAt` is `YYYY-MM-DD`. `odometerReading` is an integer of 0 or more.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized." }` |
| Signed in without access to that vehicle | `403` | `{ "message": "Forbidden." }` |
| Missing `vehicleId` | `400` | `{ "message": "Missing vehicle." }` |
| Missing odometer reading | `400` | `{ "message": "Missing odometer reading." }` |
| Missing recorded date | `400` | `{ "message": "Missing recorded date." }` |
| Odometer reading is not a whole number | `400` | `{ "message": "Odometer reading must be a whole number." }` |
| Odometer reading is negative | `400` | `{ "message": "Odometer reading must be zero or greater." }` |
| Recorded date is not a real `YYYY-MM-DD` date | `400` | `{ "message": "Invalid recorded date." }` |
| `vehicleId` does not exist | `404` | `{ "message": "Vehicle not found." }` |
| Update sends a different existing `vehicleId` | `400` | `{ "message": "Vehicle cannot be changed." }` |
| `:mileageLogId` is not an integer | `400` | `{ "message": "Invalid mileage log id." }` |
| Mileage log id does not exist | `404` | `{ "message": "Mileage log with id=… not found." }` |
| Mileage log is used by a service log | `400` | `{ "message": "Mileage log is used by a service log and can't be deleted." }` |

## Service logs

Every route uses `authorizeRoles("admin", "area_admin", "maintenance")`. A missing session is `401` `{ "message": "Unauthorized! No token provided." }`. A signed-in user without one of those roles is `403` `{ "message": "One of these roles is required: admin, area_admin, maintenance." }`.

An admin or a maintenance user may create, update, and delete a service log for any vehicle. An area admin may do that only when the vehicle belongs to an area they administer. A vehicle outside that scope is `403` `{ "message": "Not authorized for the specified area." }`. `GET` is not limited by area.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/service-logs` | Admin, area admin, or maintenance | `200` array of every service log, newest `servicedAt` first. |
| `GET` | `/api/service-logs/:serviceLogId` | Admin, area admin, or maintenance | `200` with one service log. |
| `GET` | `/api/service-logs/vehicle/:vehicleId` | Admin, area admin, or maintenance | `200` array of that vehicle's service logs, newest `servicedAt` first. |
| `POST` | `/api/service-logs` | Admin, area admin for that vehicle, or maintenance | `201` with the created service log. Also creates the attached mileage log. |
| `PUT` | `/api/service-logs/:serviceLogId` | Admin, area admin for the current and new vehicle, or maintenance | `200` with the updated service log. Updates the attached mileage log's reading, vehicle, and date. |
| `DELETE` | `/api/service-logs/:serviceLogId` | Admin, area admin for that vehicle, or maintenance | `200` `{ "message": "Service log deleted successfully." }`. The mileage log stays. |

Create and update body: `{ "userId": 1, "vehicleId": 2, "serviceTypeId": 1, "miles": 12050, "maintenanceNeedId": null, "servicedAt": "2026-07-02" }`. `maintenanceNeedId` may be omitted. `miles` is a whole number of 0 or more and is stored on a new mileage log at create. That mileage log's `userId` is the signed-in user. The service log's `userId` is a user who holds the maintenance role. The form lists those workers.

Success body: `{ "id", "userId", "vehicleId", "serviceTypeId", "mileageLogId", "maintenanceNeedId", "servicedAt", "user": { "id", "firstName", "lastName" }, "vehicle": { "id", "universityId" }, "serviceType": { "id", "name" }, "mileageLog": { "id", "odometerReading" }, "maintenanceNeed": { "id", "title" } or null, "createdAt", "updatedAt" }`. `maintenanceNeedId` must be a maintenance need for that same vehicle.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without `admin`, `area_admin`, or `maintenance` | `403` | `{ "message": "One of these roles is required: admin, area_admin, maintenance." }` |
| Area admin uses a vehicle outside their areas | `403` | `{ "message": "Not authorized for the specified area." }` |
| Missing `userId`, `vehicleId`, `serviceTypeId`, `miles`, or `servicedAt` | `400` | `{ "message": "Missing user." }` / `Missing vehicle.` / `Missing service type.` / `Missing mileage.` / `Missing serviced at.` |
| Id is not a positive integer | `400` | `{ "message": "Invalid user." }` / `Invalid vehicle.` / `Invalid service type.` |
| `miles` is not a whole number | `400` | `{ "message": "Mileage must be a whole number." }` |
| `miles` is negative | `400` | `{ "message": "Mileage must be zero or greater." }` |
| `maintenanceNeedId` is not a positive integer | `400` | `{ "message": "Invalid maintenance need." }` |
| `maintenanceNeedId` does not exist | `404` | `{ "message": "Maintenance need not found." }` |
| `maintenanceNeedId` belongs to a different vehicle | `400` | `{ "message": "Maintenance need is for a different vehicle." }` |
| `servicedAt` is not a real `YYYY-MM-DD` date | `400` | `{ "message": "Invalid serviced at." }` |
| `servicedAt` is after today | `400` | `{ "message": "serviced_at cannot be after current date." }` |
| `userId` does not exist | `404` | `{ "message": "User not found." }` |
| `userId` does not have the maintenance role | `400` | `{ "message": "User does not have maintenance role." }` |
| `vehicleId` does not exist | `404` | `{ "message": "Vehicle not found." }` |
| `serviceTypeId` does not exist | `404` | `{ "message": "Service type not found." }` |
| `:serviceLogId` or `:vehicleId` is not an integer | `400` | `{ "message": "Invalid service log id." }` / `{ "message": "Invalid vehicle id." }` |
| Service log id does not exist | `404` | `{ "message": "Service log with id=… not found." }` |

## Maintenance needs

Every `/api/maintenance-needs` route uses `authorizeRoles("admin", "area_admin", "maintenance")`. Admins and maintenance users see every need and every vehicle. An area admin sees and changes needs only when the vehicle is in an area they administer. A missing token is `401` `{ "message": "Unauthorized! No token provided." }`. A signed-in user without one of those roles is `403` `{ "message": "One of these roles is required: admin, area_admin, maintenance." }`. An area admin using a vehicle outside their areas is `403` `{ "message": "Unauthorized for this area." }`.

`authorId` is always the signed-in user. A body `authorId` is ignored. `issueReportId` must be null unless the signed-in user is an admin or area admin. On create, a non-null `issueReportId` fills every field the body leaves out from the issue report: title `Maintenance Needed`, that report's vehicle, assignee (only if they have the maintenance role), and description, `outOfService` true, priority `None`, status `Open`, and `resolvedAt` null. Fields the body sends are kept, and the issue report is set to `moved_to_maintenance` with today's `resolvedAt` in the same transaction (Feature 14, US-14.7).

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/maintenance-needs` | Admin, area admin, or maintenance | `200` array, newest `createdAt` first. Area admins only receive needs for their vehicles. |
| `GET` | `/api/maintenance-needs/options` | Admin, area admin, or maintenance | `200` `{ "vehicles", "assignees" }` for the create and edit form. Vehicles follow the same area rule and each includes `condition` (Feature 18). Assignees are users who hold the maintenance role. |
| `GET` | `/api/maintenance-needs/:maintenanceNeedId` | Admin, area admin for that vehicle, or maintenance | `200` with one maintenance need. |
| `POST` | `/api/maintenance-needs` | Admin, area admin for that vehicle, or maintenance | `201` with the created maintenance need. |
| `PUT` | `/api/maintenance-needs/:maintenanceNeedId` | Admin, area admin for the current vehicle and the vehicle in the body, or maintenance | `200` with the updated maintenance need. |
| `DELETE` | `/api/maintenance-needs/:maintenanceNeedId` | Admin, area admin for that vehicle, or maintenance | `200` `{ "message": "Maintenance need deleted." }`. A need used by a service log is `400` `{ "message": "Maintenance need is used by a service log and can't be deleted." }`. |

Success body: `{ "id", "issueReportId", "authorId", "vehicleId", "assigneeId", "title", "description", "outOfService", "priority", "status", "resolvedAt", "author", "assignee", "vehicle", "createdAt", "updatedAt" }`. `author` and `assignee` are `{ "id", "firstName", "lastName" }` (`assignee` is null when unset). `vehicle` is `{ "id", "color", "make", "model", "licensePlate", "areaId", "universityId" }`. `resolvedAt` is `yyyy-mm-dd` or null.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Signed in without admin, area admin, or maintenance | `403` | `{ "message": "One of these roles is required: admin, area_admin, maintenance." }` |
| Area admin and the vehicle is outside their areas | `403` | `{ "message": "Unauthorized for this area." }` |
| Missing or whitespace-only title | `400` | `{ "message": "Missing title." }` |
| Title longer than 50 characters | `400` | `{ "message": "Title cannot be longer than 50 characters." }` |
| Missing `vehicleId` | `400` | `{ "message": "Missing vehicle id." }` |
| `vehicleId` does not exist | `400` | `{ "message": "Vehicle does not exist." }` |
| `assigneeId` does not exist | `400` | `{ "message": "User does not exist." }` |
| Assignee does not have the maintenance role | `400` | `{ "message": "User does not have maintenance role." }` |
| Missing `outOfService` | `400` | `{ "message": "Out of service boolean is required." }` |
| `outOfService` is not a boolean | `400` | `{ "message": "Out of service boolean must be a boolean." }` |
| Missing `priority` | `400` | `{ "message": "Priority is required." }` |
| `priority` is not High, Medium, Low, or None | `400` | `{ "message": "Priority must be Low, Medium, High, or None." }` |
| Missing `status` | `400` | `{ "message": "Status is required." }` |
| `status` is not Open, In Progress, Completed, or Canceled | `400` | `{ "message": "Status must be Open, In Progress, Completed, or Canceled." }` |
| `resolvedAt` is not `yyyy-mm-dd` | `400` | `{ "message": "Resolved at date must be in format yyyy-mm-dd." }` |
| `resolvedAt` is before 1950-01-01 or after today | `400` | `{ "message": "Resolved at date must be between 1950 and today." }` |
| Status is Open or In Progress and a valid `resolvedAt` was sent | `201` or `200` | `resolvedAt` is stored as null. |
| Status is Completed or Canceled and `resolvedAt` is null | `201` or `200` | `resolvedAt` is stored as today's date. |
| `issueReportId` does not exist | `400` | `{ "message": "Issue report id does not exist." }` |
| `issueReportId` is already used by a maintenance need | `400` | `{ "message": "Issue report already belongs to a maintenance need." }` |
| Maintenance need id does not exist | `404` | `{ "message": "Maintenance need does not exist." }` |

## Notes (Feature 14)

Every note route uses `authenticate`. The caller must be able to read the note's parent, by that parent's own rules: a vehicle request's requester or an admin / area admin of its area (Feature 8); an issue report's author or an admin / area admin of the vehicle's area (Feature 10); any admin or maintenance user, or an area admin of the vehicle's area, for a maintenance need (Feature 11). Hidden notes (`isVisible: false`) are only returned to admins, area admins, and maintenance users.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/requests/:requestId/notes` | Can read the vehicle request | `200` array of notes, oldest `createdAt` first |
| `GET` | `/api/issue-reports/:issueReportId/notes` | Can read the issue report | `200` array, same order |
| `GET` | `/api/maintenance-needs/:maintenanceNeedId/notes` | Can read the maintenance need | `200` array, same order |
| `GET` | `/api/notes/:noteId` | Can read the parent (and the note, if hidden) | `200` with one note |
| `POST` | `/api/notes` | Can read the parent | `201` with the created note. Body: exactly one of `vehicleRequestId`, `issueReportId`, `maintenanceNeedId`; `content`; optional `isVisible` (default `true`) and `includeInEmail` (default `false`, unused for now). `authorId` is always the signed-in user. |
| `DELETE` | `/api/notes/:noteId` | Admin, or the author while no one else has posted after it on the same parent | `204` with no body |

Success body: `{ "id", "vehicleRequestId", "issueReportId", "maintenanceNeedId", "authorId", "author", "content", "isVisible", "includeInEmail", "createdAt", "updatedAt" }`. `author` is `{ "id", "firstName", "lastName" }`. Two of the three parent ids are `null`.

| Condition | Status | Body |
| --------- | ------ | ---- |
| No Bearer token | `401` | `{ "message": "Unauthorized! No token provided." }` |
| Parent id in the URL or body is not a whole number | `400` | `{ "message": "Invalid request id." }`, `"Invalid issue report id."`, or `"Invalid maintenance need id."` |
| Note id is not a whole number | `400` | `{ "message": "Invalid note id." }` |
| Body has none, or more than one, of the parent ids | `400` | `{ "message": "Exactly one of vehicleRequestId, issueReportId, or maintenanceNeedId is required." }` |
| `content` missing, not text, or empty after trimming and sanitizing | `400` | `{ "message": "Note content is required." }` |
| `isVisible` / `includeInEmail` not a boolean | `400` | `{ "message": "isVisible must be true or false." }` / `{ "message": "includeInEmail must be true or false." }` |
| Parent does not exist | `404` | `{ "message": "Vehicle request with id=12 not found." }` (or `Issue report …` / `Maintenance need …`) |
| Note does not exist, or is hidden and the caller can't see hidden notes | `404` | `{ "message": "Note with id=1 not found." }` |
| Caller can't read the parent | `403` | `{ "message": "You do not have access to this record." }` |
| `isVisible: false` from a user without admin, area admin, or maintenance | `403` | `{ "message": "Only admins, area admins, and maintenance users can post hidden notes." }` |
| Non-admin deleting someone else's note | `403` | `{ "message": "You can only delete your own notes." }` |
| Non-admin deleting their note after someone else posted on the same parent | `400` | `{ "message": "Notes can only be deleted before someone replies." }` |

## Conventions

- Flat JSON responses (no `{ success, data }` envelope).
- Errors: `{ "message": "..." }`.
- Authenticated routes: `Authorization: Bearer <token>`.

## Vehicle Requests (Feature 8)

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/me/requests` | Bearer | `200` array of the signed-in user's requests and the requests they are a linked driver on (Feature 24, FR-007). Each row adds `isDriver`. |
| `GET` | `/api/requests` | `authenticateAreaAdmin` | `200` all requests (admin) or those in managed areas (area admin). Each includes `vehicleProblems` (Feature 18, below). |
| `POST` | `/api/requests` | Bearer | `201` with the created request, owned by the signed-in user |
| `GET` | `/api/requests/:requestId` | Bearer | `200` if the user owns it, manages its area, or is linked to one of its drivers (Feature 24); `isDriver` is `true` for that last case. A manager also receives `vehicleProblems` and `driverProblems` (Feature 18); the requester does not. `POST` and `PUT` responses follow the same rule. |
| `PUT` | `/api/requests/:requestId` | Bearer | `200` with the updated request. Omitted fields keep their stored values. |
| `GET` | `/api/requests/:requestId/vehicle-options` | `authenticateAreaAdmin` | `200` array of `{ vehicle, conflictingRequestIds, status, problems, nextService }` for every vehicle in the request's area, retired ones included. `nextService` is `{ milesLeft, dueDate }`: the fewest miles left and earliest due date across service types (Feature 18) |

Body fields: `areaId`, `purpose`, `startAt`, `endAt`, `allDay`, `numberOfPeople`, `drivers` (array of driver ids), `destinations` (ordered array of `{ id }` for saved destinations or `{ name, addressLine1, addressLine2, city, state, zipCode }` for new ones). `PUT` also takes `status` and `vehicles` (array of vehicle ids, managers only).

Responses include `area`, `user`, `approver`, and flattened `drivers`, ordered `destinations`, and `vehicles`. All-day `startAt`/`endAt` are returned as `YYYY-MM-DD`.

**Problems (Feature 18).** A problem is `{ type, blocking, message }`; `service_due` problems also carry `service` (the service type's name) and `due`: `overdue`, `date` (with `dueDate`), or `miles` (with `milesLeft` and `tripMiles`). Types: `retired`, `out_of_service`, `booked` (blocking, FR-005); `service_due`, `plate_expires` (warnings, FR-006); `license_expires` (drivers, FR-007). `vehicleProblems` is `{ <vehicleId>: [problem] }` and `driverProblems` is `{ <driverId>: [problem] }`, listing only ids that have problems. Both are `{}` unless the request is `pending`, `awaiting_vehicle`, or `reserved` and its trip hasn't ended.

| Condition | Status | Body |
| --------- | ------ | ---- |
| Missing `areaId`, `purpose`, `startAt`, `endAt`, `numberOfPeople`, `drivers`, or `destinations` | `400` | `{ "message": "Missing <field>." }` |
| `numberOfPeople` not a non-negative integer | `400` | `numberOfPeople must be a non-negative integer.` |
| End before start | `400` | `endAt cannot be before startAt.` |
| Same destination twice in a row | `400` | `A destination is listed twice in a row.` |
| More than 10 destinations | `400` | `A trip can have at most 10 destinations.` |
| Driver not approved / license expired / expires before trip ends | `400` | `<Name> is not an approved driver.` / `<Name>'s license has expired.` / `<Name>'s license expires before the trip ends.` |
| Vehicle outside the request's area | `400` | `Vehicles must belong to the request's area.` |
| Newly added vehicle is retired, out of service, or booked for an overlapping trip (vehicles already on the request are kept) | `400` | `Vehicle <universityId> can't be assigned. Retired.` / `… Out of service: <need titles>.` / `… Booked for another trip at the same time.` |
| Requester assigns vehicles, sets a status other than `cancelled` or `returned`, or edits a non-pending request | `403` | |
| A driver on the trip (not the requester) edits it or sets a status other than `returned` | `403` | `Only the requester can edit this request.` / `Only admins can change a request's status.` |
| Requester or driver sets `returned` on a trip that isn't `reserved` | `400` | `Only a reserved trip can be marked returned.` |
| Requester or driver sets `returned` before the trip starts (all-day trips: before its first day) | `400` | `You can mark the trip returned once it starts.` |
| Requester calls `GET /api/requests` or `vehicle-options` | `403` | `{ "message": "Area admin role required." }` |
| Request not found or not visible to the user | `404` | `Vehicle request with id=… not found.` |

### Address search (Feature 8, FR-008)

Proxies Google Places so the key stays on the server. Any signed-in user. Pass the same `sessionToken` (a client-generated UUID) to every call for one address so Google bills them as one session.

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/places/autocomplete?input=…&sessionToken=…` | Bearer | `200` array of `{ placeId, name, description }`, biased toward campus, US only |
| `GET` | `/api/places/:placeId?sessionToken=…` | Bearer | `200` `{ addressLine1, addressLine2, city, state, zipCode }` |
| `GET` | `/api/places/:placeId/miles-from-campus` | `admin` or `area_admin` | `200` `{ milesFromCampus }`: one-way driven miles from campus (Google Routes; billed per call) |

| Condition | Status | Body |
| --------- | ------ | ---- |
| `input` shorter than 3 or longer than 200 characters | `400` | `Enter 3 to 200 characters to search.` |
| Bad `sessionToken` / `placeId` | `400` | `Invalid session token.` / `Invalid place id.` |
| `GOOGLE_MAPS_API_KEY` not set | `503` | `Address search isn't available.` |
| Google request failed | `502` | `Address search failed.` |

### Lists for the request form

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/destinations/selectable` | Bearer | `200` array of official destinations (`isSaved: true`) by name: `{ id, name, addressLine1, addressLine2, city, state, zipCode, milesFromCampus }` |

In a request, `drivers` carries `{ id, firstName, lastName, hasCDL }` only, and `vehicles` omits the VIN or serial number. `hasCDL` is Feature 22. Vehicle options include each vehicle's `vehicleType.requiresCDL`.

The request form loads drivers from Feature 7's `GET /api/drivers/selectable`.

A stop in `destinations` is `{ id }` or `{ name, addressLine1, addressLine2, city, state, zipCode }`. A new stop requires `name`, `addressLine1`, `city`, and `state` (at most 255 characters each) and is saved unofficial (`isSaved: false`). `{ id }` of an unofficial destination returns `400` unless the request already has it.

### Delete guards

Requests are never deleted, so these return `400` while a request points at the row: `DELETE /api/destinations/:id`, `/api/vehicles/:id`, `/api/drivers/:id`, `/api/areas/:id`, and `/api/users/:id` (for the user who made the request). Deleting a user who only approved a request clears `approverId`.

## Emails (Feature 16)

| Method | Endpoint | Auth | Success |
| ------ | -------- | ---- | ------- |
| `GET` | `/api/vehicles/:vehicleId/reservation-email` | Admin, or area admin of the vehicle's area | `200` with the eight reservation-email fields. Missing text is `null`. |
| `PUT` | `/api/vehicles/:vehicleId/reservation-email` | Area admin of the vehicle's area | `200` with the saved fields. Blank text is stored as `null`. |
| `GET` | `/api/requests/:requestId/emails` | Requester, area admin of the request's area, or system admin | `200` array of `{ id, vehicle_request_id, kind, subject, body, sender_user_id, recipient_user_ids, read, sent_at }` in send order. |
| `POST` | `/api/requests/:requestId/emails` | Same as the list | `201` with the custom email. Body `{ "body": "..." }`. |

`GET /api/requests/:requestId` by the requester marks that request's unread staff emails read. The request body is unchanged.

`sendReservationEmail({ requestId, vehicleId, senderUserId })` in `backend/app/services/requestEmails.js` sends one reservation email for the current assignment. It is not an HTTP route. Every sent email, including status and custom mail, goes out through SMTP (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`).

`npm run send-trip-instructions` (`backend/scripts/send-trip-instructions.mjs`) is the Feature 23 job. It emails drivers on the next Chicago day's approved trips the vehicle type instructions (the area's, or the default when the area has none) and stores them on the request stream. The command does not check the clock. The server cron runs it at 4:00 AM America/Chicago. The subject is `Reservation <id> instructions: <trip name>`. Replies go to that area's admins. That message uses the same plain-text and HTML letter as other mail. It is not an HTTP route. A visible note on a request (`POST /api/notes`, `isVisible: true`) also emails the requester, the drivers, and the area admins, except the user who wrote the note. The subject is the trip name. The body is the note text, a blank line, then the posting user's name and email. Replies go to that email. The SMTP message is those words as plain text and as a simple HTML letter, sent from the authenticated mailbox.

| Condition | Status | Body |
| --------- | ------ | ---- |
| System admin, or area admin of another area, saves a reservation email | `403` | `{ "message": "Area admin of this vehicle's area required." }` |
| Maintenance, or anyone else, reads or sends on a stream | `403` | `{ "message": "You cannot view emails for this request." }` |
| Custom email body empty or whitespace | `400` | `{ "message": "Missing email." }` |

A custom email's subject is `Reservation <id>`. Its body is the message. Recipients are the requester and the area admins of the request's area, excluding the sender.

## UI/UX backlog changes (scratch branch, not yet specced)

Added or changed while working through `docs/ui-ux-backlog.md`. Where this section and an earlier row disagree, this section is current; fold it into the owning feature's spec and rows when the spec is written.

| Method | Endpoint | Auth | Change |
| ------ | -------- | ---- | ------ |
| `GET` | `/api/nav-counts` | Bearer | **New** (#15). `200` `{ requests, issueReports, maintenanceNeeds, vehicles, drivers, vehicleTypes }`, each a number or `null` when the caller can't open that page. `requests`: requests in the caller's areas (admins: all) that are pending or awaiting a vehicle, or are headed for a trip with a problem on an assigned vehicle; each counts once. `issueReports`: pending reports on vehicles in their areas. `maintenanceNeeds` (admins, area admins, maintenance users): every Open/In Progress need they can see (admins and maintenance users: all; area admins: their areas). `vehicles` (admins, area admins, maintenance users): vehicles they can see whose status is out of service, service overdue or due soon, or plate expired or expiring (the Vehicles page's "Needs attention"). `drivers` (admins and area admins): approved or pending drivers whose license has expired or expires within 30 days. `vehicleTypes` (admins and area admins): types missing the pickup and return instructions drivers would see. Admins: types with no default. Area admins: types with no default where one of their areas also has none of its own. |
| `GET` | `/api/destinations/:destinationId/trips` | Admin or area admin | **New** (#69). `200` array of `{ id, purpose, startAt, endAt, allDay, status, numberOfPeople, area, user }` for requests that stop there, newest first, scoped like `GET /api/requests`. Bad id `400`, unknown `404`. |
| `GET` | `/api/vehicles/:vehicleId` | (unchanged) | Also returns `recentTrips` (#20): up to 5 reserved or returned trips that have happened, newest first, in the `upcomingTrips` shape. |
| `PUT` | `/api/requests/:requestId` | (unchanged) | A request with vehicles that would become `awaiting_vehicle` (approval, or re-saving the same vehicles) is `reserved` instead (#5). |
| `POST` | `/api/service-logs` | (unchanged) | Accepts `serviceTypeIds: [..]` instead of `serviceTypeId` (#26): one service log per type, sharing one mileage log; responds `201` with the array. Empty list `400` `Missing service type.`, non-ids `400` `Invalid service type.`, unknown `404` `Service type not found.`, and nothing is saved. |
| `POST`/`PUT` | `/api/requests…` | (unchanged) | A new stop (address fields, no `id`) at an address that's already stored uses that destination instead of creating one: street, unit, city and state match ignoring case and punctuation; ZIP only when both have one; an official destination wins, then the oldest. The same new address twice in one trip is one destination (#6). |
| `PUT` | `/api/service-logs/visits/:mileageLogId` | Admin, area admin (their areas), maintenance | **New (#54).** Edits a whole visit (the service logs sharing that reading). Body as create, with `serviceTypeIds: [..]`; services not listed are removed, new ones added, and every one gets the user, need, and date; the reading takes `miles` and the date. Same checks as create, plus `400` `Vehicle cannot be changed.`; `400` `Invalid service visit id.`; `404` `Service visit with id=N not found.`. Responds with the visit's logs. |
| `DELETE` | `/api/service-logs/visits/:mileageLogId` | Admin, area admin (their areas), maintenance | **New (#54).** Deletes every service log at the visit; the reading stays. `200` `{ "message": "Service visit deleted successfully." }`. |
| `GET` | `/api/vehicle-type-instructions` | (unchanged) | Area admins also get the defaults (`areaId: null`), read-only; `GET /:id` of a default works for them, writes stay `403`. `?vehicleTypeId=` lists one type's (`400` `Invalid vehicle type id.`) (#9). |
| `GET` | `/api/requests`, `/api/me/requests`, `/api/issue-reports`, `/api/maintenance-needs` | (unchanged) | Each row adds `noteCount` and `lastNoteAt` (ISO time, or `null`), counting only notes the caller may read; hidden notes count only for people who can see them (#73). |
| `GET` | `/api/mileage-logs?vehicleId=`, `/api/mileage-logs/:mileageLogId` | (unchanged) | Adds `services: ["Oil Change", …]`, the service types logged at that reading; `[]` when it was entered by hand (#56). |
| `POST`/`PUT` | `/api/mileage-logs…`, `/api/service-logs…` | (unchanged) | Readings must be at least the highest reading on or before their date and at most the lowest after it (#3): `400` `Odometer reading can't be lower than 12,050 mi, recorded Oct 1, 2026.` / `…can't be higher than…`. Mileage log dates can't be in the future: `400` `Recorded date can't be in the future.` |
| `POST` | `/api/vehicles` | (unchanged) | Optional `odometerReading` (#19) becomes the first mileage log (today); not a whole number ≥ 0 is `400` `Starting odometer reading must be a whole number of 0 or more.` |
| `POST`/`PUT` | `/api/vehicles…` | (unchanged) | VINs are letters and digits without I, O, Q: `400` `VIN can only use letters and numbers, and never I, O, or Q.` Purchase date no earlier than the year before the model year: `400` `Purchase date must be in 2014 or later for a 2015 vehicle.` (checked when either changes). |
| `DELETE` | `/api/vehicles/:vehicleId` | (unchanged) | A vehicle with mileage logs, service logs, issue reports, or maintenance needs is `400` `Vehicle has mileage logs and issue reports and can't be deleted. Set its status to retired instead.` (#4). |
| `DELETE` | `/api/users/:id` | (unchanged) | A user with mileage logs, or who wrote issue reports or maintenance needs, is `400` `User has mileage logs, issue reports, and maintenance needs and can't be deleted.` (#4). |
| `DELETE` | `/api/vehicle-types/:id`, `/api/areas/:id` | (unchanged) | Their vehicle type instructions are deleted with them (#4). `?moveVehiclesTo=<id>` moves the vehicles there in the same transaction, then deletes (#33). Self or unknown target `400`; moving serial-numbered vehicles to a VIN type `400` naming them; an area with requests stays `400`. |
| all | `/api/issue-reports…`, issue report notes | (changed) | Users whose only role is maintenance get `403` `Maintenance users can't use issue reports.` (notes: the notes API's `403`) (#28). `GET /api/issue-reports/assignees` lists admins and the vehicle's area admins only; assigning anyone else is `400` `Assignee must be an admin or an area admin for this vehicle.` |
| `PUT` | `/api/maintenance-needs/:id` | (unchanged) | Sending the need's current `issueReportId` back is no change, so maintenance users can save needs made from issue reports; only a different id needs admin or area admin (Feature 24, US-24.10). Never changes `authorId` (#2). `GET /api/maintenance-needs/options` vehicles include `universityId` and `year` (#37). |
| — | various | — | Messages reworded (#29): `Missing area.` / `Missing start date.` / `Missing end date.` / `Missing number of people.`, `Choose an area that exists.`, `Enter a real start date.`, `The trip can't end before it starts.`, `Number of people must be a whole number of 1 or more.` (0 is no longer allowed, #64), `Serviced date can't be in the future.`, `Missing serviced date.`, `Enter a real serviced date.`, `Choose whether the destination is official.`, `Official must be yes or no.` |
