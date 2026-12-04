import db from "../models/index.js";
import logger from "../config/logger.js";
import { parseId } from "../helpers/fields.js";
import { canViewRequest } from "../authorization/vehicleRequestScope.js";
import { listRequestEmails, sendCustomEmail, toStreamEmail } from "../services/requestEmails.js";

const exports = {};

const forbidden = (res) => res.status(403).send({ message: "You cannot view emails for this request." });

const loadRequest = (requestId) => db.vehicleRequest.findByPk(requestId);

exports.list = async (req, res) => {
  try {
    const requestId = parseId(req.params.requestId);
    if (requestId === null) {
      return res.status(400).send({ message: "Invalid request id." });
    }

    const request = await loadRequest(requestId);
    if (!request) {
      return res.status(404).send({ message: `Vehicle request with id=${requestId} not found.` });
    }

    if (!canViewRequest(req.user, request)) {
      return forbidden(res);
    }

    const rows = await listRequestEmails(request.id);
    const hideRead = request.userId === req.user.id;
    return res.send(rows.map((row) => toStreamEmail(row, { hideRead })));
  } catch (err) {
    logger.error(`request email list failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to fetch emails." });
  }
};

exports.create = async (req, res) => {
  try {
    const requestId = parseId(req.params.requestId);
    if (requestId === null) {
      return res.status(400).send({ message: "Invalid request id." });
    }

    const request = await loadRequest(requestId);
    if (!request) {
      return res.status(404).send({ message: `Vehicle request with id=${requestId} not found.` });
    }

    if (!canViewRequest(req.user, request)) {
      return forbidden(res);
    }

    const body = typeof req.body?.body === "string" ? req.body.body.trim() : "";
    if (!body) {
      return res.status(400).send({ message: "Missing email." });
    }

    const email = await sendCustomEmail({ request, sender: req.user, body });
    return res.status(201).send(toStreamEmail(email, { hideRead: request.userId === req.user.id }));
  } catch (err) {
    logger.error(`request email send failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to send email." });
  }
};

export default exports;
