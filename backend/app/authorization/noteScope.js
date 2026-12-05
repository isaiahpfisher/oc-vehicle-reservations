import db from "../models/index.js";
import { canAccessArea, holdsAnyRole, holdsOnlyRole } from "./authorization.js";
import { canViewRequest } from "./vehicleRequestScope.js";

/**
 * Feature 14: who may read a note's parent follows that parent's own feature.
 * - Vehicle request (Feature 8): the requester, a driver on the trip (Feature 24), or an admin / area admin of its area.
 * - Issue report (Feature 10): the author, or an admin / area admin of the vehicle's area.
 * - Maintenance need (Feature 11): admins and maintenance users, or an area admin of the vehicle's area.
 */
const vehicleInclude = { model: db.vehicle, as: "vehicle", attributes: ["id", "areaId"] };

export const NOTE_PARENTS = {
  vehicleRequestId: {
    param: "requestId",
    invalidMessage: "Invalid request id.",
    notFoundMessage: (id) => `Vehicle request with id=${id} not found.`,
    // Feature 24: the trip's drivers may read it too, so load who they are.
    load: (id) =>
      db.vehicleRequest.findByPk(id, {
        include: [
          {
            model: db.vehicleRequestDriver,
            as: "requestDrivers",
            include: [{ model: db.driver, as: "driver", attributes: ["id", "userId"] }],
          },
        ],
      }),
    canRead: canViewRequest,
  },
  issueReportId: {
    param: "issueReportId",
    invalidMessage: "Invalid issue report id.",
    notFoundMessage: (id) => `Issue report with id=${id} not found.`,
    load: (id) => db.issueReport.findByPk(id, { include: [vehicleInclude] }),
    // UI/UX backlog #28: maintenance-only users can't open issue reports, so they can't read their notes either.
    canRead: (user, report) =>
      !holdsOnlyRole(user, "maintenance") && (report.authorId === user.id || canAccessArea(user, report.vehicle.areaId)),
  },
  maintenanceNeedId: {
    param: "maintenanceNeedId",
    invalidMessage: "Invalid maintenance need id.",
    notFoundMessage: (id) => `Maintenance need with id=${id} not found.`,
    load: (id) => db.maintenanceNeed.findByPk(id, { include: [vehicleInclude] }),
    canRead: (user, need) => holdsAnyRole(user, ["maintenance"]) || canAccessArea(user, need.vehicle.areaId),
  },
};

/** Admins, area admins, and maintenance users may see and post hidden notes (`isVisible: false`). */
export const canSeeHiddenNotes = (user) => holdsAnyRole(user, ["area_admin", "maintenance"]);
