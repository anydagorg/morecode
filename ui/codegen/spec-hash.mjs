import { createHash } from "node:crypto";

/** A hash of what the OpenAPI document says, not of how it is laid out. */
export function specHash(text) {
  return createHash("sha256")
    .update(JSON.stringify(JSON.parse(text)))
    .digest("hex");
}
