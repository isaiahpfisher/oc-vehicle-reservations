import { Sequelize } from "sequelize";
import sequelize from "../config/sequelizeInstance.js";
import userModel from "./user.model.js";
import sessionModel from "./session.model.js";
import roleModel from "./role.model.js";
import areaModel from "./area.model.js";
import vehicleTypeModel from "./vehicleType.model.js";
import serviceTypeModel from "./serviceType.model.js";
import destinationModel from "./destination.model.js";
import vehicleModel from "./vehicle.model.js";
import driverModel from "./driver.model.js";
import vehicleRequestModel from "./vehicleRequest.model.js";
import vehicleRequestDestinationModel from "./vehicleRequestDestination.model.js";
import vehicleRequestDriverModel from "./vehicleRequestDriver.model.js";
import vehicleRequestVehicleModel from "./vehicleRequestVehicle.model.js";
import issueReportModel from "./issueReport.model.js";
import mileageLogModel from "./mileageLog.model.js";
import serviceLogModel from "./serviceLog.model.js";
import maintenanceNeedModel from "./maintenanceNeed.model.js";
import vehicleTypeInstructionModel from "./vehicleTypeInstruction.model.js";
import noteModel from "./note.model.js";
import vehicleReservationEmailModel from "./vehicleReservationEmail.model.js";
import requestEmailModel from "./requestEmail.model.js";
import requestEmailRecipientModel from "./requestEmailRecipient.model.js";

const db = {};
db.Sequelize = Sequelize;
db.sequelize = sequelize;

// Register models and associations here as features define them, e.g.:
db.user = userModel(sequelize, Sequelize);
db.session = sessionModel(sequelize, Sequelize);
db.area = areaModel(sequelize, Sequelize);
db.vehicleType = vehicleTypeModel(sequelize, Sequelize);
db.role = roleModel(sequelize, Sequelize);
db.serviceType = serviceTypeModel(sequelize, Sequelize);
db.destination = destinationModel(sequelize, Sequelize);
db.vehicle = vehicleModel(sequelize, Sequelize);
db.driver = driverModel(sequelize, Sequelize);
db.vehicleRequest = vehicleRequestModel(sequelize, Sequelize);
db.vehicleRequestDestination = vehicleRequestDestinationModel(sequelize, Sequelize);
db.vehicleRequestDriver = vehicleRequestDriverModel(sequelize, Sequelize);
db.vehicleRequestVehicle = vehicleRequestVehicleModel(sequelize, Sequelize);
db.issueReport = issueReportModel(sequelize, Sequelize);
db.mileageLog = mileageLogModel(sequelize, Sequelize);
db.serviceLog = serviceLogModel(sequelize, Sequelize);
db.maintenanceNeed = maintenanceNeedModel(sequelize, Sequelize);
db.vehicleTypeInstruction = vehicleTypeInstructionModel(sequelize, Sequelize);
db.note = noteModel(sequelize, Sequelize);
db.vehicleReservationEmail = vehicleReservationEmailModel(sequelize, Sequelize);
db.requestEmail = requestEmailModel(sequelize, Sequelize);
db.requestEmailRecipient = requestEmailRecipientModel(sequelize, Sequelize);

db.user.hasMany(db.session, {
  foreignKey: "userId",
  as: "sessions",
  onDelete: "CASCADE",
});

db.session.belongsTo(db.user, {
  foreignKey: "userId",
  as: "user",
});

db.user.hasMany(db.role, {
  foreignKey: "userId",
  as: "roles",
  onDelete: "CASCADE",
});

db.role.belongsTo(db.user, {
  foreignKey: "userId",
  as: "user",
});

db.area.hasMany(db.role, {
  foreignKey: "areaId",
  as: "roles",
  onDelete: "CASCADE",
});

db.role.belongsTo(db.area, {
  foreignKey: "areaId",
  as: "area",
});

// Feature 24 (FR-001): the area a user's new requests start in. Deleting the area clears it.
db.area.hasMany(db.user, { foreignKey: "defaultAreaId", as: "defaultAreaUsers", onDelete: "SET NULL" });
db.user.belongsTo(db.area, { foreignKey: "defaultAreaId", as: "defaultArea", onDelete: "SET NULL" });

db.area.hasMany(db.vehicle, {
  foreignKey: "areaId",
  as: "vehicles",
  onDelete: "RESTRICT",
});

db.vehicle.belongsTo(db.area, {
  foreignKey: "areaId",
  as: "area",
  onDelete: "RESTRICT",
});

db.vehicleType.hasMany(db.vehicle, {
  foreignKey: "vehicleTypeId",
  as: "vehicles",
  onDelete: "RESTRICT",
});

db.vehicle.belongsTo(db.vehicleType, {
  foreignKey: "vehicleTypeId",
  as: "vehicleType",
  onDelete: "RESTRICT",
});

db.user.hasOne(db.driver, {
  foreignKey: "userId",
  as: "driver",
  onDelete: "SET NULL",
});

db.driver.belongsTo(db.user, {
  foreignKey: "userId",
  as: "user",
  onDelete: "SET NULL",
});

// Feature 8: requests are never deleted, so the rows they point at can't be either (controllers answer 400 first).
db.user.hasMany(db.vehicleRequest, { foreignKey: "userId", as: "vehicleRequests", onDelete: "RESTRICT" });
db.vehicleRequest.belongsTo(db.user, { foreignKey: "userId", as: "user", onDelete: "RESTRICT" });
db.user.hasMany(db.vehicleRequest, { foreignKey: "approverId", as: "approvedVehicleRequests", onDelete: "SET NULL" });
db.vehicleRequest.belongsTo(db.user, { foreignKey: "approverId", as: "approver", onDelete: "SET NULL" });
db.area.hasMany(db.vehicleRequest, { foreignKey: "areaId", as: "vehicleRequests", onDelete: "RESTRICT" });
db.vehicleRequest.belongsTo(db.area, { foreignKey: "areaId", as: "area", onDelete: "RESTRICT" });

db.vehicleRequest.hasMany(db.vehicleRequestDestination, {
  foreignKey: "vehicleRequestId",
  as: "stops",
  onDelete: "CASCADE",
});
db.vehicleRequestDestination.belongsTo(db.vehicleRequest, {
  foreignKey: "vehicleRequestId",
  as: "vehicleRequest",
  onDelete: "CASCADE",
});
db.destination.hasMany(db.vehicleRequestDestination, {
  foreignKey: "destinationId",
  as: "requestStops",
  onDelete: "RESTRICT",
});
db.vehicleRequestDestination.belongsTo(db.destination, {
  foreignKey: "destinationId",
  as: "destination",
  onDelete: "RESTRICT",
});

db.vehicleRequest.hasMany(db.vehicleRequestVehicle, {
  foreignKey: "vehicleRequestId",
  as: "requestVehicles",
  onDelete: "CASCADE",
});
db.vehicleRequestVehicle.belongsTo(db.vehicleRequest, {
  foreignKey: "vehicleRequestId",
  as: "vehicleRequest",
  onDelete: "CASCADE",
});
db.vehicle.hasMany(db.vehicleRequestVehicle, { foreignKey: "vehicleId", as: "requestVehicles", onDelete: "RESTRICT" });
db.vehicleRequestVehicle.belongsTo(db.vehicle, { foreignKey: "vehicleId", as: "vehicle", onDelete: "RESTRICT" });

db.vehicleRequest.hasMany(db.vehicleRequestDriver, {
  foreignKey: "vehicleRequestId",
  as: "requestDrivers",
  onDelete: "CASCADE",
});
db.vehicleRequestDriver.belongsTo(db.vehicleRequest, {
  foreignKey: "vehicleRequestId",
  as: "vehicleRequest",
  onDelete: "CASCADE",
});
db.driver.hasMany(db.vehicleRequestDriver, { foreignKey: "driverId", as: "requestDrivers", onDelete: "RESTRICT" });
db.vehicleRequestDriver.belongsTo(db.driver, { foreignKey: "driverId", as: "driver", onDelete: "RESTRICT" });

db.vehicle.hasMany(db.mileageLog, {
  foreignKey: "vehicleId",
  as: "mileageLogs",
  onDelete: "RESTRICT",
});

db.mileageLog.belongsTo(db.vehicle, {
  foreignKey: "vehicleId",
  as: "vehicle",
  onDelete: "RESTRICT",
});

db.user.hasMany(db.mileageLog, {
  foreignKey: "userId",
  as: "mileageLogs",
  onDelete: "RESTRICT",
});

db.mileageLog.belongsTo(db.user, {
  foreignKey: "userId",
  as: "user",
  onDelete: "RESTRICT",
});

db.vehicle.hasMany(db.issueReport, {
  foreignKey: "vehicleId",
  as: "issueReports",
  onDelete: "RESTRICT",
});

db.issueReport.belongsTo(db.vehicle, {
  foreignKey: "vehicleId",
  as: "vehicle",
  onDelete: "RESTRICT",
});

db.vehicleRequest.hasMany(db.issueReport, {
  foreignKey: "vehicleRequestId",
  as: "issueReports",
  onDelete: "SET NULL",
});

db.issueReport.belongsTo(db.vehicleRequest, {
  foreignKey: "vehicleRequestId",
  as: "vehicleRequest",
  onDelete: "SET NULL",
});

db.user.hasMany(db.issueReport, {
  foreignKey: "authorId",
  as: "authoredIssueReports",
  onDelete: "RESTRICT",
});

db.issueReport.belongsTo(db.user, {
  foreignKey: "authorId",
  as: "author",
  onDelete: "RESTRICT",
});

db.user.hasMany(db.issueReport, {
  foreignKey: "assigneeId",
  as: "assignedIssueReports",
  onDelete: "SET NULL",
});

db.issueReport.belongsTo(db.user, {
  foreignKey: "assigneeId",
  as: "assignee",
  onDelete: "SET NULL",
});

db.user.hasMany(db.serviceLog, {
  foreignKey: "userId",
  as: "serviceLogs",
  onDelete: "RESTRICT",
});

db.serviceLog.belongsTo(db.user, {
  foreignKey: "userId",
  as: "user",
  onDelete: "RESTRICT",
});

db.vehicle.hasMany(db.serviceLog, {
  foreignKey: "vehicleId",
  as: "serviceLogs",
  onDelete: "RESTRICT",
});


db.issueReport.hasOne(db.maintenanceNeed, {
  foreignKey: "issueReportId",
  as: "maintenanceNeed",
  onDelete: "SET NULL",
});

db.maintenanceNeed.belongsTo(db.issueReport, {
  foreignKey: "issueReportId",
  as: "issueReport",
  onDelete: "SET NULL",
});

db.user.hasMany(db.maintenanceNeed, {
  foreignKey: "authorId",
  as: "authoredMaintenanceNeeds",
  onDelete: "RESTRICT",
});

db.maintenanceNeed.belongsTo(db.user, {
  foreignKey: "authorId",
  as: "author",
  onDelete: "RESTRICT",
});

db.user.hasMany(db.maintenanceNeed, {
  foreignKey: "assigneeId",
  as: "assignedMaintenanceNeeds",
  onDelete: "SET NULL",
});

db.maintenanceNeed.belongsTo(db.user, {
  foreignKey: "assigneeId",
  as: "assignee",
  onDelete: "SET NULL",
});

db.vehicle.hasMany(db.maintenanceNeed, {
  foreignKey: "vehicleId",
  as: "maintenanceNeeds",
  onDelete: "RESTRICT",
});

db.maintenanceNeed.belongsTo(db.vehicle, {
  foreignKey: "vehicleId",
  as: "vehicle",
  onDelete: "RESTRICT",
});

db.serviceLog.belongsTo(db.vehicle, {
  foreignKey: "vehicleId",
  as: "vehicle",
  onDelete: "RESTRICT",
});

db.serviceType.hasMany(db.serviceLog, {
  foreignKey: "serviceTypeId",
  as: "serviceLogs",
  onDelete: "RESTRICT",
});

db.serviceLog.belongsTo(db.serviceType, {
  foreignKey: "serviceTypeId",
  as: "serviceType",
  onDelete: "RESTRICT",
});

db.mileageLog.hasMany(db.serviceLog, {
  foreignKey: "mileageLogId",
  as: "serviceLogs",
  onDelete: "RESTRICT",
});

db.serviceLog.belongsTo(db.mileageLog, {
  foreignKey: "mileageLogId",
  as: "mileageLog",
  onDelete: "RESTRICT",
});

db.maintenanceNeed.hasMany(db.serviceLog, {
  foreignKey: { name: "maintenanceNeedId", allowNull: true },
  as: "serviceLogs",
  onDelete: "RESTRICT",
});

db.serviceLog.belongsTo(db.maintenanceNeed, {
  foreignKey: { name: "maintenanceNeedId", allowNull: true },
  as: "maintenanceNeed",
  onDelete: "RESTRICT",
});

db.vehicleType.hasMany(db.vehicleTypeInstruction, {
  foreignKey: "vehicleTypeId",
  as: "vehicleTypeInstructions",
  onDelete: "RESTRICT",
});

db.vehicleTypeInstruction.belongsTo(db.vehicleType, {
  foreignKey: "vehicleTypeId",
  as: "vehicleType",
  onDelete: "RESTRICT",
});

db.area.hasMany(db.vehicleTypeInstruction, {
  foreignKey: "areaId",
  as: "vehicleTypeInstructions",
  onDelete: "RESTRICT",
});

db.vehicleTypeInstruction.belongsTo(db.area, {
  foreignKey: "areaId",
  as: "area",
  onDelete: "RESTRICT",
});

// Feature 14: a note belongs to exactly one parent and goes when its parent is deleted.
db.vehicleRequest.hasMany(db.note, { foreignKey: "vehicleRequestId", as: "notes", onDelete: "CASCADE" });
db.note.belongsTo(db.vehicleRequest, { foreignKey: "vehicleRequestId", as: "vehicleRequest", onDelete: "CASCADE" });
db.issueReport.hasMany(db.note, { foreignKey: "issueReportId", as: "notes", onDelete: "CASCADE" });
db.note.belongsTo(db.issueReport, { foreignKey: "issueReportId", as: "issueReport", onDelete: "CASCADE" });
db.maintenanceNeed.hasMany(db.note, { foreignKey: "maintenanceNeedId", as: "notes", onDelete: "CASCADE" });
db.note.belongsTo(db.maintenanceNeed, { foreignKey: "maintenanceNeedId", as: "maintenanceNeed", onDelete: "CASCADE" });
db.user.hasMany(db.note, { foreignKey: "authorId", as: "notes", onDelete: "RESTRICT" });
db.note.belongsTo(db.user, { foreignKey: "authorId", as: "author", onDelete: "RESTRICT" });

// Feature 16: one reservation email per vehicle, and the request's email stream.
db.vehicle.hasOne(db.vehicleReservationEmail, { foreignKey: "vehicleId", as: "reservationEmail", onDelete: "CASCADE" });
db.vehicleReservationEmail.belongsTo(db.vehicle, { foreignKey: "vehicleId", as: "vehicle", onDelete: "CASCADE" });
db.vehicleRequest.hasMany(db.requestEmail, { foreignKey: "vehicleRequestId", as: "emails", onDelete: "RESTRICT" });
db.requestEmail.belongsTo(db.vehicleRequest, { foreignKey: "vehicleRequestId", as: "vehicleRequest", onDelete: "RESTRICT" });
db.vehicle.hasMany(db.requestEmail, { foreignKey: "vehicleId", as: "requestEmails", onDelete: "SET NULL" });
db.requestEmail.belongsTo(db.vehicle, { foreignKey: "vehicleId", as: "vehicle", onDelete: "SET NULL" });
db.user.hasMany(db.requestEmail, { foreignKey: "senderUserId", as: "sentRequestEmails", onDelete: "SET NULL" });
db.requestEmail.belongsTo(db.user, { foreignKey: "senderUserId", as: "sender", onDelete: "SET NULL" });
db.requestEmail.hasMany(db.requestEmailRecipient, { foreignKey: "requestEmailId", as: "recipients", onDelete: "CASCADE" });
db.requestEmailRecipient.belongsTo(db.requestEmail, { foreignKey: "requestEmailId", as: "requestEmail", onDelete: "CASCADE" });
db.user.hasMany(db.requestEmailRecipient, { foreignKey: "userId", as: "requestEmailRecipients", onDelete: "RESTRICT" });
db.requestEmailRecipient.belongsTo(db.user, { foreignKey: "userId", as: "user", onDelete: "RESTRICT" });

export default db;
