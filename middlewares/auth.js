const jwt = require("jsonwebtoken");

const User = require("../models/user");

const authenticate = (req, res, next) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = header.slice("Bearer ".length).trim();

  if (!token) {
    return res.status(401).json({ message: "No token provided" });
  }

  if (!process.env.JWT_SECRET) {
    return res
      .status(500)
      .json({ message: "Server authentication is not configured" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    return next();
  } catch (error) {
    return res.status(403).json({ message: "Invalid token provided" });
  }
};

// Must run after authenticate. Loads the user from the DB and only lets
// admins through.
const authorize = async (req, res, next) => {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ message: "No user on the request" });
    }

    const user = await User.findByPk(req.user.id);

    if (!user) {
      return res.status(401).json({ message: "User no longer exists" });
    }

    if (user.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Sorry, only Admin can access this resource" });
    }

    return next();
  } catch (error) {
    return res
      .status(500)
      .json({ message: "Internal server error: " + error.message });
  }
};

module.exports = { authenticate, authorize };
