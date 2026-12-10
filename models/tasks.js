const { DataTypes } = require("sequelize");
const sequelize = require("../config/db");
const User = require("./user");

const TASK_STATUSES = ["todo", "in_progress", "done", "cancelled"];

const Task = sequelize.define(
  "Task",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      allowNull: false,
    },
    title: {
      type: DataTypes.STRING,
      allowNull: false,
      validate: {
        notEmpty: true,
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    status: {
      type: DataTypes.ENUM(...TASK_STATUSES),
      allowNull: false,
      defaultValue: "todo",
    },
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    assigneeId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    dueDate: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "tasks",
    timestamps: true,
  },
);

User.hasMany(Task, {
  foreignKey: "userId",
  as: "tasks",
  onDelete: "CASCADE", // deleting a user deletes their tasks
});
Task.belongsTo(User, { foreignKey: "userId", as: "user" });

User.hasMany(Task, {
  foreignKey: "assigneeId",
  as: "assignedTasks",
  onDelete: "SET NULL", // deleting an assignee unassigns their tasks
});
Task.belongsTo(User, { foreignKey: "assigneeId", as: "assignee" });

module.exports = { Task, TASK_STATUSES };
