/**
 * Feature 23: send tomorrow's vehicle-type instructions.
 * The server cron runs this at 4:00 AM America/Chicago. This command does not check the clock. See docs/cron-job.md.
 * Usage (from backend/): npm run send-trip-instructions
 */
import path from "path";
import { fileURLToPath } from "url";
import db from "../app/models/index.js";
import { enableSmtp } from "../app/services/mailer.js";
import { sendTomorrowInstructionEmails } from "../app/services/tripInstructions.js";

/** Returns `{ exitCode, message }`. Sends for the next America/Chicago day whenever it is run. */
export const sendTripInstructions = async (now = new Date()) => {
  const { sent } = await sendTomorrowInstructionEmails(now);
  const message = sent === 1 ? "Sent 1 instruction email." : `Sent ${sent} instruction emails.`;
  return { exitCode: 0, message };
};

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    enableSmtp();
    const { exitCode, message } = await sendTripInstructions();
    (exitCode === 0 ? console.log : console.error)(message);
    process.exitCode = exitCode;
  } catch (err) {
    console.error(`send-trip-instructions failed: ${err.message}`);
    process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
}
