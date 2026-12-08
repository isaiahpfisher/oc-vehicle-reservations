/**
 * Feature 24: accept a phone number however it's typed — (405) 425-1234, 405.425.1234, 4054251234, +1 405… — and return
 * it the one way drivers store it (405-425-1234). Anything that isn't 10 digits (11 with a leading 1) comes back as
 * typed, so the format check can say what's wrong. Mirrors `normalizePhoneNumber` in frontend/src/models/drivers.js.
 */
export const normalizePhoneNumber = (text) => {
  let digits = text.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) digits = digits.slice(1);
  return digits.length === 10 ? `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}` : text;
};
