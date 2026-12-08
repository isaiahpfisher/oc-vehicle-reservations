import db from "../models/index.js";
import logger from "../config/logger.js";
import { ROLE_NAMES } from "../models/role.model.js";
import { parseId, requiredInt } from "../helpers/fields.js";
import { driverInclude, rolesInclude, toLinkedDriverResponse, toUserResponse } from "../helpers/users.js";
import { isAdmin } from "../authorization/authorization.js";
import { listText } from "../helpers/text.js";

const exports = {};

/** A body `defaultAreaId`: `null` clears it, an existing area's id sets it, anything else is `undefined` (invalid). */
const parseDefaultArea = async (value) => {
  if (value === null) {
    return null;
  }
  const areaId = requiredInt(value);
  if (areaId === null || !(await db.area.count({ where: { id: areaId } }))) {
    return undefined;
  }
  return areaId;
};

const notFound = (res, userId) => res.status(404).send({ message: `User with id=${userId} not found.` });

/** `:id` as an integer, or `null` after sending a 400. */
const userIdParam = (req, res) => {
  const userId = parseId(req.params.id);
  if (userId === null) {
    res.status(400).send({ message: "Invalid user id." });
  }
  return userId;
};

/**
 * Validate a PUT body's `roles` into unique `{ role, areaId }` rows.
 * Returns `{ rows }` or `{ error }` with a 400 message.
 */
const parseRoles = async (roles) => {
  if (!Array.isArray(roles)) {
    return { error: "Roles must be an array." };
  }
  if (!roles.every((entry) => ROLE_NAMES.includes(entry?.role))) {
    return { error: "Invalid role." };
  }

  const rows = roles.map(({ role, areaId }) => ({ role, areaId: role === "area_admin" ? requiredInt(areaId) : null }));

  const areaIds = new Set(rows.filter(({ role }) => role === "area_admin").map(({ areaId }) => areaId));
  const allAreasExist =
    !areaIds.has(null) && (areaIds.size === 0 || (await db.area.count({ where: { id: [...areaIds] } })) === areaIds.size);
  if (!allAreasExist) {
    return { error: "Area admin role requires a valid area." };
  }

  const unique = new Map(rows.map((row) => [`${row.role}:${row.areaId}`, row]));
  return { rows: [...unique.values()] };
};

exports.findAll = async (req, res) => {
  try {
    const users = await db.user.findAll({
      attributes: ["id", "firstName", "lastName", "email", "createdAt", "defaultAreaId"],
      include: rolesInclude(),
      order: [
        ["lastName", "ASC"],
        ["firstName", "ASC"],
      ],
    });

    return res.send(users.map(toUserResponse));
  } catch (err) {
    logger.error(`User findAll failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to fetch users." });
  }
};

exports.findOne = async (req, res) => {
  try {
    const userId = userIdParam(req, res);
    if (userId === null) return;

    // Non-admins may only read themselves; anyone else looks like a missing user.
    if (userId !== req.user.id && !isAdmin(req.user)) {
      return notFound(res, userId);
    }

    const user = await db.user.findByPk(userId, { include: [...rolesInclude(), ...driverInclude()] });
    if (!user) {
      return notFound(res, userId);
    }

    return res.send({ ...toUserResponse(user), driver: toLinkedDriverResponse(user.driver) });
  } catch (err) {
    logger.error(`User findOne failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to fetch user." });
  }
};

exports.update = async (req, res) => {
  try {
    const userId = userIdParam(req, res);
    if (userId === null) return;

    const user = await db.user.findByPk(userId);
    if (!user) {
      return notFound(res, userId);
    }

    // Feature 24 (FR-001): the body may change roles, the default area, or both; a field left out is unchanged.
    const body = req.body ?? {};
    const changesRoles = Object.hasOwn(body, "roles");
    const changesDefaultArea = Object.hasOwn(body, "defaultAreaId");
    if (!changesRoles && !changesDefaultArea) {
      return res.status(400).send({ message: "Nothing to update." });
    }

    let rows = null;
    if (changesRoles) {
      const parsed = await parseRoles(body.roles);
      if (parsed.error) {
        return res.status(400).send({ message: parsed.error });
      }
      rows = parsed.rows;

      if (userId === req.user.id && !rows.some(({ role }) => role === "admin")) {
        return res.status(400).send({ message: "You cannot remove your own admin role." });
      }
    }

    let defaultAreaId;
    if (changesDefaultArea) {
      defaultAreaId = await parseDefaultArea(body.defaultAreaId);
      if (defaultAreaId === undefined) {
        return res.status(400).send({ message: "Invalid default area." });
      }
    }

    // Name and email come from Google (Feature 1 FR-006); only roles and the default area change here.
    await db.sequelize.transaction(async (transaction) => {
      if (rows) {
        await db.role.destroy({ where: { userId }, transaction });
        await db.role.bulkCreate(
          rows.map((row) => ({ ...row, userId })),
          { transaction },
        );
      }
      if (changesDefaultArea) {
        await user.update({ defaultAreaId }, { transaction });
      }
    });

    await user.reload({ include: rolesInclude() });
    return res.send(toUserResponse(user));
  } catch (err) {
    logger.error(`User update failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to update user." });
  }
};

exports.remove = async (req, res) => {
  try {
    const userId = userIdParam(req, res);
    if (userId === null) return;

    if (userId === req.user.id) {
      return res.status(400).send({ message: "You cannot delete your own account." });
    }

    const user = await db.user.findByPk(userId);
    if (!user) {
      return notFound(res, userId);
    }

    // Feature 8: requests are never deleted, so a user who made requests stays.
    if ((await db.vehicleRequest.count({ where: { userId } })) > 0) {
      return res.status(400).send({ message: "User has vehicle requests and can't be deleted." });
    }

    // Feature 13: a service log names the user who the service is recorded for.
    if ((await db.serviceLog.count({ where: { userId } })) > 0) {
      return res.status(400).send({ message: "User has service logs and can't be deleted." });
    }

    // Feature 14: notes keep their author so threads stay readable.
    if ((await db.note.count({ where: { authorId: userId } })) > 0) {
      return res.status(400).send({ message: "User has notes and can't be deleted." });
    }

    // UI/UX backlog #4: records that name the user as their author keep them too, instead of the delete failing with a 500.
    const authored = [
      [db.mileageLog, { userId }, "mileage logs"],
      [db.issueReport, { authorId: userId }, "issue reports"],
      [db.maintenanceNeed, { authorId: userId }, "maintenance needs"],
    ];
    const counts = await Promise.all(authored.map(([model, where]) => model.count({ where })));
    const kept = authored.filter((_, i) => counts[i] > 0).map(([, , label]) => label);
    if (kept.length) {
      return res.status(400).send({ message: `User has ${listText(kept)} and can't be deleted.` });
    }

    await user.destroy();
    return res.status(204).send();
  } catch (err) {
    logger.error(`User delete failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to delete user." });
  }
};

export default exports;
