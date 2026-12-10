const jwt = require("jsonwebtoken");

// Issues the JWT that the authenticate/authorize middlewares expect.
const signToken = (user) =>
  jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

module.exports = { signToken };
