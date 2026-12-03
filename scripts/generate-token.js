// Mints a JWT signed with JWT_SECRET from .env, for testing protected routes.
//
//   node scripts/generate-token.js
//   node scripts/generate-token.js '{"id":1,"email":"student@example.com"}' 2h
//
// Then send it as: Authorization: Bearer <token>
require("dotenv").config();

const jwt = require("jsonwebtoken");

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET is not set in .env -- cannot sign a token.");
  process.exit(1);
}

const payloadArg = process.argv[2];
const expiresIn = process.argv[3] || "1h";

let payload = { id: 1, email: "student@example.com" };

if (payloadArg) {
  try {
    payload = JSON.parse(payloadArg);
  } catch (error) {
    console.error("Payload must be valid JSON, e.g. '{\"id\":1,\"role\":\"admin\"}'");
    process.exit(1);
  }
}

const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn });

console.log(token);
