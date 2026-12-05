import { canAccessArea, isAdmin } from "./authorization.js";

/**
 * Feature 24 (FR-002): the user is linked to one of the request's drivers. Needs the request loaded with
 * `requestDrivers.driver.userId` (`requestInclude()` or `driverUsersInclude()`).
 */
export const isTripDriver = (user, request) => (request.requestDrivers ?? []).some(({ driver }) => driver?.userId === user.id);

/**
 * Requesters see their own requests, and the trip's drivers see it too (Feature 24, FR-002); admins and area admins
 * also see requests in the areas they manage.
 */
export const canViewRequest = (user, request) =>
  request.userId === user.id || isTripDriver(user, request) || canAccessArea(user, request.areaId);

/** True if the user may approve, assign vehicles to, or change the status of this request. */
export const canManageRequest = (user, request) => canAccessArea(user, request.areaId);

/** `where` clause for `GET /requests`: every request for admins, managed areas for area admins (FR-002). */
export const managedRequestsWhere = (user) =>
  isAdmin(user) ? {} : { areaId: user.roles.filter(({ role }) => role === "area_admin").map(({ areaId }) => areaId) };
