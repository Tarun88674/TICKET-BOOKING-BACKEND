import * as crypto from "crypto";

export function generateTicketNumber() {
  const random = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `EVT-${Date.now()}-${random}`;
}
