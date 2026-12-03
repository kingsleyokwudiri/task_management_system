const express = require("express");
const jwt = require("jsonwebtoken");

const router = express.Router();
const User = require("../models/user");
const { authenticate, authorize } = require("../middlewares/auth");
const {
  parsePositiveIntId,
  handleSequelizeError,
} = require("../utils/routeHelpers");

const withoutPassword = (user) => {
  const safeUser = user.toJSON();
  delete safeUser.password;
  return safeUser;
};

const signToken = (user) =>
  jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, {
    expiresIn: "1h",
  });

const sendUserError = (res, error, fallbackMessage) =>
  handleSequelizeError(res, error, fallbackMessage, {
    uniqueMessage: "A user with that email already exists",
  });

router.post("/users", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({ message: "Email is required" });
    }

    if (typeof password !== "string" || password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }

    const user = await User.create({
      name: name.trim(),
      email: email.trim(),
      password,
    });

    return res.status(201).json({
      message: "User created successfully",
      user: withoutPassword(user),
    });
  } catch (error) {
    return sendUserError(res, error, "Unable to create user");
  }
});

// Issues the JWT that the authenticate/authorize middlewares expect.
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    if (!process.env.JWT_SECRET) {
      return res
        .status(500)
        .json({ message: "Server authentication is not configured" });
    }

    const user = await User.findOne({ where: { email: email.trim() } });

    if (!user || !(await user.validPassword(password))) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    return res.json({
      message: "Login successful",
      token: signToken(user),
      user: withoutPassword(user),
    });
  } catch (error) {
    return sendUserError(res, error, "Unable to log in");
  }
});

router.get("/users", authenticate, authorize, async (req, res) => {
  try {
    const users = await User.findAll({
      attributes: { exclude: ["password"] },
    });

    return res.json({ message: "users retrieved successfully", users });
  } catch (error) {
    return sendUserError(res, error, "error retrieving users");
  }
});

const getUserById = async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const foundUser = await User.findOne({
      where: { id },
      attributes: { exclude: ["password"] },
    });

    if (!foundUser) {
      return res.status(404).json({ message: "User not found" });
    }

    return res
      .status(200)
      .json({ message: "The user found successfully", foundUser });
  } catch (error) {
    return sendUserError(res, error, "error retrieving user");
  }
};

router.get("/users/:id", authenticate, authorize, getUserById);
router.get("/user/:id", authenticate, authorize, getUserById);

// Admin-only role management, so promotion never happens through registration.
router.patch("/users/:id/role", authenticate, authorize, async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid user id" });
    }

    const { role } = req.body || {};

    if (!["user", "admin"].includes(role)) {
      return res
        .status(400)
        .json({ message: 'role must be either "user" or "admin"' });
    }

    const user = await User.findByPk(id);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.role = role;
    await user.save();

    return res.json({
      message: `User role updated to ${role}`,
      user: withoutPassword(user),
    });
  } catch (error) {
    return sendUserError(res, error, "Unable to update user role");
  }
});

module.exports = router;
