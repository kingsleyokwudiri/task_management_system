const express = require("express");

const router = express.Router();
const taskController = require("../controllers/taskController");
const { authenticate, authorize } = require("../middlewares/auth");

// The two GET routes are public.
router.get("/tasks", taskController.listTasks);
router.get("/tasks/:id", taskController.getTaskById);
router.get("/task/:id", taskController.getTaskById);

router.post("/tasks", authenticate, taskController.createTask);

router.patch("/tasks/:id", authenticate, taskController.updateTask);
router.patch("/task/:id", authenticate, taskController.updateTask);

router.delete("/tasks/:id", authenticate, authorize, taskController.deleteTask);
router.delete("/task/:id", authenticate, authorize, taskController.deleteTask);

module.exports = router;
