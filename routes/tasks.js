const express = require("express");

const router = express.Router();
const User = require("../models/user");
const { Task, TASK_STATUSES } = require("../models/tasks");
const { authenticate, authorize } = require("../middlewares/auth");
const {
  parsePositiveIntId,
  handleSequelizeError,
} = require("../utils/routeHelpers");

// Include the task's owner and assignee, never password hashes
const withUser = {
  include: [
    {
      model: User,
      as: "user",
      attributes: { exclude: ["password"] },
    },
    {
      model: User,
      as: "assignee",
      attributes: { exclude: ["password"] },
    },
  ],
};

const isValidDateInput = (value) =>
  (typeof value === "string" || typeof value === "number") &&
  String(value).trim() !== "" &&
  !Number.isNaN(Date.parse(value));

const parseBodyId = (value) =>
  typeof value === "number"
    ? Number.isInteger(value) && value >= 1 && value <= 2147483647
      ? value
      : null
    : parsePositiveIntId(value);

const requireAdminUser = async (req, forbiddenMessage) => {
  const currentUser = await User.findByPk(req.user.id);
  if (!currentUser) {
    return { status: 401, message: "User no longer exists" };
  }
  if (currentUser.role !== "admin") {
    return { status: 403, message: forbiddenMessage };
  }
  return null;
};

const resolveAssigneeId = async (
  req,
  assigneeId,
  alreadyVerifiedAdmin = false,
) => {
  if (assigneeId === undefined) return { provided: false, value: undefined };
  if (assigneeId === null) return { provided: true, value: null };

  const parsed = parseBodyId(assigneeId);
  if (!parsed) {
    return { error: { status: 400, message: "Invalid assigneeId" } };
  }

  if (parsed !== req.user.id && !alreadyVerifiedAdmin) {
    const authError = await requireAdminUser(
      req,
      "Only admins can assign tasks to other users",
    );
    if (authError) {
      return { error: authError };
    }
  }

  const assignee = await User.findByPk(parsed);
  if (!assignee) {
    return { error: { status: 400, message: "Assignee user not found" } };
  }

  return { provided: true, value: parsed };
};

const sendTaskError = (res, error, fallbackMessage) =>
  handleSequelizeError(res, error, fallbackMessage, {
    foreignKeyStatus: 401,
    foreignKeyMessage: "User no longer exists",
  });

// Get all tasks
router.get("/tasks", async (req, res) => {
  try {
    const tasks = await Task.findAll({
      ...withUser,
      order: [["createdAt", "DESC"]],
    });

    return res.json({ message: "Tasks retrieved successfully", tasks });
  } catch (error) {
    return sendTaskError(res, error, "Unable to retrieve tasks");
  }
});

// Get a task by id
const getTaskById = async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    const task = await Task.findByPk(id, withUser);

    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    return res.json({ message: "Task found successfully", task });
  } catch (error) {
    return sendTaskError(res, error, "Unable to retrieve task");
  }
};

router.get("/tasks/:id", getTaskById);
router.get("/task/:id", getTaskById);

// Add a new task. The owner always comes from the JWT, never the body.
router.post("/tasks", authenticate, async (req, res) => {
  try {
    const { title, description, status, assigneeId, dueDate } = req.body || {};

    if (typeof title !== "string" || !title.trim()) {
      return res.status(400).json({ message: "A task needs a title" });
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      return res
        .status(400)
        .json({ message: "Description must be a string or null" });
    }

    if (status !== undefined && !TASK_STATUSES.includes(status)) {
      return res.status(400).json({
        message: `status must be one of: ${TASK_STATUSES.join(", ")}`,
      });
    }

    if (
      dueDate !== undefined &&
      dueDate !== null &&
      !isValidDateInput(dueDate)
    ) {
      return res.status(400).json({ message: "Invalid dueDate" });
    }

    const resolvedAssignee = await resolveAssigneeId(req, assigneeId);
    if (resolvedAssignee.error) {
      return res
        .status(resolvedAssignee.error.status)
        .json({ message: resolvedAssignee.error.message });
    }

    const payload = {
      title: title.trim(),
      description,
      dueDate,
      userId: req.user.id,
    };

    if (status !== undefined) {
      payload.status = status;
    }

    if (resolvedAssignee.provided) {
      payload.assigneeId = resolvedAssignee.value;
    }

    const task = await Task.create(payload);

    return res.status(201).json({ message: "Task created successfully", task });
  } catch (error) {
    return sendTaskError(res, error, "Unable to create task");
  }
});

const updateTask = async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    const task = await Task.findByPk(id);

    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    let isVerifiedAdmin = false;
    if (task.userId !== req.user.id) {
      const authError = await requireAdminUser(
        req,
        "You do not have permission to update this task",
      );
      if (authError) {
        return res
          .status(authError.status)
          .json({ message: authError.message });
      }
      isVerifiedAdmin = true;
    }

    const { title, description, status, assigneeId, dueDate } = req.body || {};

    if (title !== undefined) {
      if (typeof title !== "string" || !title.trim()) {
        return res.status(400).json({ message: "Title cannot be empty" });
      }
      task.title = title.trim();
    }

    if (description !== undefined) {
      if (description !== null && typeof description !== "string") {
        return res
          .status(400)
          .json({ message: "Description must be a string or null" });
      }
      task.description = description;
    }

    if (status !== undefined) {
      if (!TASK_STATUSES.includes(status)) {
        return res.status(400).json({
          message: `status must be one of: ${TASK_STATUSES.join(", ")}`,
        });
      }
      task.status = status;
    }

    if (dueDate !== undefined) {
      if (dueDate !== null && !isValidDateInput(dueDate)) {
        return res.status(400).json({ message: "Invalid dueDate" });
      }
      task.dueDate = dueDate;
    }

    const resolvedAssignee = await resolveAssigneeId(
      req,
      assigneeId,
      isVerifiedAdmin,
    );
    if (resolvedAssignee.error) {
      return res
        .status(resolvedAssignee.error.status)
        .json({ message: resolvedAssignee.error.message });
    }
    if (resolvedAssignee.provided) {
      task.assigneeId = resolvedAssignee.value;
    }

    await task.save();

    return res.json({ message: "Task updated successfully", task });
  } catch (error) {
    return sendTaskError(res, error, "Unable to update task");
  }
};

router.patch("/tasks/:id", authenticate, updateTask);
router.patch("/task/:id", authenticate, updateTask);

// Delete a task (admin only)
const deleteTask = async (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      return res.status(400).json({ message: "Invalid task id" });
    }

    const task = await Task.findByPk(id);

    if (!task) {
      return res.status(404).json({ message: "Task not found" });
    }

    await task.destroy();

    return res.json({ message: "Task deleted successfully", task });
  } catch (error) {
    return sendTaskError(res, error, "Unable to delete task");
  }
};

router.delete("/tasks/:id", authenticate, authorize, deleteTask);
router.delete("/task/:id", authenticate, authorize, deleteTask);

module.exports = router;
