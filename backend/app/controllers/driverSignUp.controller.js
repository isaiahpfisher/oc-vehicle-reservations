import db from "../models/index.js";
import logger from "../config/logger.js";
import { LICENSE_STATES } from "../models/driver.model.js";
import { requiredText } from "../helpers/fields.js";
import { normalizePhoneNumber } from "../helpers/phone.js";

const exports = {};

const PHONE_TAKEN = "Phone number already taken.";
const USER_TAKEN = "User is already linked to a driver.";
const NO_DRIVER = "No driver record.";
const PHONE_NUMBER = /^\d{3}-\d{3}-\d{4}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_FORMAT = "License expiration date must be in format 'yyyy-mm-dd'.";

/** A body field by its camelCase name or its snake_case alias. */
const field = (body, ...keys) => {
  const key = keys.find((name) => Object.prototype.hasOwnProperty.call(body, name));
  return key ? { present: true, value: body[key] } : { present: false };
};

const readName = (value, label) => {
  const text = requiredText(value);
  if (text === null) {
    return { message: `Missing ${label.toLowerCase()}.` };
  }

  return text.length > 255 ? { message: `${label} too long.` } : { value: text };
};

const readPhoneNumber = (value) => {
  const text = requiredText(value);
  if (text === null) {
    return { message: "Missing phone number." };
  }

  // Feature 24: however it was typed, store it as xxx-xxx-xxxx.
  const phone = normalizePhoneNumber(text);
  return PHONE_NUMBER.test(phone) ? { value: phone } : { message: "Phone number must be in format 'xxx-xxx-xxxx'." };
};

/** Feature 24: where trip emails go. Trimmed and lowercased, with the same rules as the admin Driver form. */
const readEmail = (value) => {
  const text = requiredText(value);
  if (text === null) {
    return { message: "Missing email." };
  }

  if (text.length > 255) {
    return { message: "Email too long." };
  }

  return EMAIL.test(text) ? { value: text.toLowerCase() } : { message: "Email must be a valid email address." };
};

const readLicenseState = (value) => {
  const text = requiredText(value);
  if (text === null) {
    return { message: "Missing license state." };
  }

  return LICENSE_STATES.includes(text) ? { value: text } : { message: "Invalid license state." };
};

const readExpirationDate = (value) => {
  const text = requiredText(value);
  if (text === null) {
    return { message: "Missing license expiration date." };
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    return { message: DATE_FORMAT };
  }

  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return { message: DATE_FORMAT };
  }

  return { value: text };
};

const REQUIRED_FIELDS = [
  ["firstName", ["firstName", "first_name"], (value) => readName(value, "First name")],
  ["lastName", ["lastName", "last_name"], (value) => readName(value, "Last name")],
  ["email", ["email"], readEmail],
  ["phoneNumber", ["phoneNumber", "phone_number"], readPhoneNumber],
  ["licenseState", ["licenseState", "license_state"], readLicenseState],
  ["licenseExpirationDate", ["licenseExpirationDate", "license_expiration_date"], readExpirationDate],
];

/**
 * Validate sign-up fields. `userId`, `status`, and `approvedAt` in the body are ignored.
 * On update, a field left out of the body keeps its stored value.
 */
const resolveSignUp = async (body, driver = null) => {
  const creating = !driver;
  const values = {};

  for (const [name, keys, reader] of REQUIRED_FIELDS) {
    const input = field(body ?? {}, ...keys);
    if (input.present || creating) {
      const read = reader(input.value);
      if (read.message) {
        return read;
      }

      values[name] = read.value;
    }
  }

  if (values.phoneNumber) {
    const other = await db.driver.findOne({ where: { phoneNumber: values.phoneNumber }, attributes: ["id"] });
    if (other && other.id !== driver?.id) {
      return { message: PHONE_TAKEN };
    }
  }

  return { values };
};

const toDriverResponse = (driver) => ({
  id: driver.id,
  userId: driver.userId,
  firstName: driver.firstName,
  lastName: driver.lastName,
  email: driver.email,
  phoneNumber: driver.phoneNumber,
  licenseState: driver.licenseState,
  licenseExpirationDate: driver.licenseExpirationDate,
  status: driver.status,
  approvedAt: driver.approvedAt,
  createdAt: driver.createdAt,
  updatedAt: driver.updatedAt,
});

const findOwnDriver = (userId) => db.driver.findOne({ where: { userId } });

const sendWriteError = (res, err, action) => {
  if (err.name === "SequelizeUniqueConstraintError") {
    const phone = Object.keys(err.fields ?? {}).some((key) => key.includes("phone_number"));
    return res.status(400).send({ message: phone ? PHONE_TAKEN : USER_TAKEN });
  }

  logger.error(`driver sign-up ${action} failed: ${err.message}`);
  return res.status(500).send({ message: `Failed to ${action} driver.` });
};

exports.findMine = async (req, res) => {
  try {
    const driver = await findOwnDriver(req.user.id);
    if (!driver) {
      return res.status(404).send({ message: NO_DRIVER });
    }

    return res.send(toDriverResponse(driver));
  } catch (err) {
    logger.error(`driver sign-up find failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to fetch driver." });
  }
};

exports.create = async (req, res) => {
  try {
    if (await findOwnDriver(req.user.id)) {
      return res.status(400).send({ message: USER_TAKEN });
    }

    const read = await resolveSignUp(req.body);
    if (read.message) {
      return res.status(400).send(read);
    }

    const driver = await db.driver.create({
      ...read.values,
      userId: req.user.id,
      status: "pending",
      approvedAt: null,
    });

    return res.status(201).send(toDriverResponse(driver));
  } catch (err) {
    return sendWriteError(res, err, "create");
  }
};

exports.update = async (req, res) => {
  try {
    const driver = await findOwnDriver(req.user.id);
    if (!driver) {
      return res.status(404).send({ message: NO_DRIVER });
    }

    const read = await resolveSignUp(req.body, driver);
    if (read.message) {
      return res.status(400).send(read);
    }

    await driver.update(read.values);
    return res.send(toDriverResponse(driver));
  } catch (err) {
    return sendWriteError(res, err, "update");
  }
};

export default exports;
