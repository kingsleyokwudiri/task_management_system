require("dotenv").config();

const express = require("express");
const userRouter = require("./routes/user.js");
const taskRouter = require("./routes/tasks.js");
const sequelize = require("./config/db.js");
require("./models/user.js");
require("./models/tasks.js");

const app = express();

app.use(express.json());

app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }
  return next(err);
});

app.use("/api/", userRouter);
app.use("/api/", taskRouter);

app.use((req, res) => {
  res.status(404).json({ message: `Route ${req.method} ${req.url} not found` });
});

app.use((err, req, res, next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ message: "Internal server error" });
});

const PORT = process.env.PORT || 5000;

// Fails fast with a readable message instead of a Sequelize/Postgres internal
// error when .env is missing or incomplete.
const REQUIRED_ENV = ["DB_NAME", "DB_USER", "JWT_SECRET"];

const startServer = async () => {
  const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);

  if (missingEnv.length) {
    console.error(
      `Missing required environment variables: ${missingEnv.join(", ")}. ` +
        "Copy .env.example to .env and fill in your values.",
    );
    process.exit(1);
  }

  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });
    console.log("Database connection established successfully");
  } catch (err) {
    console.error(
      `There was an error connecting to the database -------- ${err.message}`,
    );
    process.exit(1);
  }

  return app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
};

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
