const express = require("express");

const router = express.Router();
const userController = require("../controllers/userController");
const { authenticate, authorize } = require("../middlewares/auth");

router.post("/users", userController.createUser);
router.post("/login", userController.login);

router.get("/users", authenticate, authorize, userController.listUsers);

router.get("/users/:id", authenticate, authorize, userController.getUserById);
router.get("/user/:id", authenticate, authorize, userController.getUserById);

router.patch(
  "/users/:id/role",
  authenticate,
  authorize,
  userController.updateUserRole,
);

module.exports = router;
