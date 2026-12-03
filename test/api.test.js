const { describe, it, before, after, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const { app } = require("../index");
const User = require("../models/user");
const { Task } = require("../models/tasks");

let server;
let baseUrl;

const makeToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });

const makeUserRecord = (overrides = {}) => {
  const data = {
    id: 1,
    name: "Alice",
    email: "alice@example.com",
    password: "$2a$10$hashedpassword",
    role: "user",
    ...overrides,
  };
  return {
    ...data,
    toJSON() {
      return { ...data };
    },
    async validPassword(pw) {
      return pw === "secret123";
    },
    async save() {
      data.role = this.role;
      return this;
    },
  };
};

const makeTaskRecord = (overrides = {}) => {
  const record = {
    id: 10,
    title: "Write tests",
    description: "Cover all routes",
    status: "todo",
    userId: 1,
    assigneeId: null,
    dueDate: null,
    saveCalls: 0,
    destroyCalls: 0,
    ...overrides,
    async save() {
      this.saveCalls += 1;
      return this;
    },
    async destroy() {
      this.destroyCalls += 1;
    },
  };
  return record;
};

describe("Task Management API", () => {
  before(async () => {
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  afterEach((t) => {
    t.mock.restoreAll();
  });

  describe("Models", () => {
    it("defines expected fields and timestamps on Task and User", () => {
      assert.deepEqual(Object.keys(Task.rawAttributes), [
        "id",
        "title",
        "description",
        "status",
        "userId",
        "assigneeId",
        "dueDate",
        "createdAt",
        "updatedAt",
      ]);

      assert.deepEqual(Object.keys(User.rawAttributes), [
        "id",
        "name",
        "email",
        "password",
        "role",
      ]);
    });
  });

  describe("General & error handling", () => {
    it("returns 404 JSON for unknown routes", async () => {
      const res = await fetch(`${baseUrl}/api/nonexistent`);
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.match(body.message, /not found/i);
    });

    it("returns 400 JSON for malformed JSON payloads", async () => {
      const res = await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad json",
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.message, "Invalid JSON payload");
    });

    it("returns 400 instead of 500 when request body is missing", async () => {
      const res = await fetch(`${baseUrl}/api/login`, { method: "POST" });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.message, "Email and password are required");
    });
  });

  describe("Users & Auth", () => {
    it("registers a user and omits password from the response", async (t) => {
      t.mock.method(User, "create", async (payload) =>
        makeUserRecord({ id: 2, name: payload.name, email: payload.email }),
      );

      const res = await fetch(`${baseUrl}/api/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Bob",
          email: "bob@example.com",
          password: "password123",
        }),
      });

      assert.equal(res.status, 201);
      const body = await res.json();
      assert.equal(body.user.email, "bob@example.com");
      assert.equal(body.user.password, undefined);
    });

    it("rejects short passwords and duplicate emails", async (t) => {
      const shortRes = await fetch(`${baseUrl}/api/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Bob",
          email: "bob@example.com",
          password: "123",
        }),
      });
      assert.equal(shortRes.status, 400);

      t.mock.method(User, "create", async () => {
        const err = new Error("duplicate");
        err.name = "SequelizeUniqueConstraintError";
        throw err;
      });

      const dupRes = await fetch(`${baseUrl}/api/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Bob",
          email: "bob@example.com",
          password: "password123",
        }),
      });
      assert.equal(dupRes.status, 409);
    });

    it("logs in with valid credentials and rejects invalid credentials", async (t) => {
      t.mock.method(User, "findOne", async ({ where }) =>
        where.email === "alice@example.com" ? makeUserRecord() : null,
      );

      const okRes = await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@example.com",
          password: "secret123",
        }),
      });
      assert.equal(okRes.status, 200);
      const okBody = await okRes.json();
      assert.ok(okBody.token);
      assert.equal(okBody.user.password, undefined);

      const badRes = await fetch(`${baseUrl}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "alice@example.com",
          password: "wrong",
        }),
      });
      assert.equal(badRes.status, 401);
    });

    it("enforces admin access and validates user ids on user endpoints", async (t) => {
      const userRecord = makeUserRecord({ id: 1, role: "user" });
      const adminRecord = makeUserRecord({ id: 9, role: "admin" });

      t.mock.method(User, "findByPk", async (id) => {
        if (id === 1) return userRecord;
        if (id === 9) return adminRecord;
        return null;
      });
      t.mock.method(User, "findOne", async ({ where }) =>
        where.id === 1 ? userRecord : null,
      );

      const userToken = makeToken({ id: 1, email: "alice@example.com" });
      const adminToken = makeToken({ id: 9, email: "admin@example.com" });

      const forbiddenRes = await fetch(`${baseUrl}/api/users/1`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(forbiddenRes.status, 403);

      const badIdRes = await fetch(`${baseUrl}/api/users/abc`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(badIdRes.status, 400);

      const pluralRes = await fetch(`${baseUrl}/api/users/1`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(pluralRes.status, 200);

      const legacyRes = await fetch(`${baseUrl}/api/user/1`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(legacyRes.status, 200);

      const roleRes = await fetch(`${baseUrl}/api/users/1/role`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role: "admin" }),
      });
      assert.equal(roleRes.status, 200);
      const roleBody = await roleRes.json();
      assert.equal(roleBody.user.role, "admin");
    });
  });

  describe("Tasks", () => {
    it("gets tasks and validates task id params", async (t) => {
      const task = makeTaskRecord();
      t.mock.method(Task, "findAll", async () => [task]);
      t.mock.method(Task, "findByPk", async (id) => (id === 10 ? task : null));

      const listRes = await fetch(`${baseUrl}/api/tasks`);
      assert.equal(listRes.status, 200);
      const listBody = await listRes.json();
      assert.equal(listBody.tasks.length, 1);

      const badIdRes = await fetch(`${baseUrl}/api/tasks/not-an-id`);
      assert.equal(badIdRes.status, 400);

      const notFoundRes = await fetch(`${baseUrl}/api/tasks/999`);
      assert.equal(notFoundRes.status, 404);

      const pluralGet = await fetch(`${baseUrl}/api/tasks/10`);
      assert.equal(pluralGet.status, 200);

      const singularGet = await fetch(`${baseUrl}/api/task/10`);
      assert.equal(singularGet.status, 200);
    });

    it("validates task creation inputs and sets userId from JWT", async (t) => {
      const token = makeToken({ id: 5, email: "owner@example.com" });
      const adminToken = makeToken({ id: 9, email: "admin@example.com" });

      const emptyTitle = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "   " }),
      });
      assert.equal(emptyTitle.status, 400);

      const badStatus = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Valid", status: "bogus" }),
      });
      assert.equal(badStatus.status, 400);

      const badDate = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Valid", dueDate: "not-a-date" }),
      });
      assert.equal(badDate.status, 400);

      t.mock.method(User, "findByPk", async (id) => {
        if (id === 5) return makeUserRecord({ id: 5, role: "user" });
        if (id === 7) return makeUserRecord({ id: 7, role: "user" });
        if (id === 9) return makeUserRecord({ id: 9, role: "admin" });
        return null;
      });

      const badAssignee = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Valid", assigneeId: "abc" }),
      });
      assert.equal(badAssignee.status, 400);

      const nonAdminAssignOther = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Valid", assigneeId: 7 }),
      });
      assert.equal(nonAdminAssignOther.status, 403);

      const missingAssignee = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Valid", assigneeId: 999 }),
      });
      assert.equal(missingAssignee.status, 400);

      t.mock.method(Task, "create", async (payload) =>
        makeTaskRecord({ id: 11, ...payload }),
      );

      const selfAssignRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "Self task",
          assigneeId: 5,
        }),
      });
      assert.equal(selfAssignRes.status, 201);
      const selfBody = await selfAssignRes.json();
      assert.equal(selfBody.task.assigneeId, 5);

      const okRes = await fetch(`${baseUrl}/api/tasks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: "  Ship fix  ",
          description: "Ready",
          status: "in_progress",
          assigneeId: 7,
          dueDate: "2026-12-31T00:00:00.000Z",
        }),
      });
      assert.equal(okRes.status, 201);
      const body = await okRes.json();
      assert.equal(body.task.title, "Ship fix");
      assert.equal(body.task.userId, 9);
      assert.equal(body.task.assigneeId, 7);
      assert.equal(body.task.status, "in_progress");
    });

    it("enforces ownership/admin on PATCH and validates status", async (t) => {
      const task = makeTaskRecord({ id: 10, userId: 1 });
      t.mock.method(Task, "findByPk", async (id) => (id === 10 ? task : null));
      t.mock.method(User, "findByPk", async (id) => {
        if (id === 1) return makeUserRecord({ id: 1, role: "user" });
        if (id === 2) return makeUserRecord({ id: 2, role: "user" });
        if (id === 9) return makeUserRecord({ id: 9, role: "admin" });
        return null;
      });

      const ownerToken = makeToken({ id: 1, email: "owner@example.com" });
      const otherToken = makeToken({ id: 2, email: "other@example.com" });
      const adminToken = makeToken({ id: 9, email: "admin@example.com" });

      const forbiddenRes = await fetch(`${baseUrl}/api/tasks/10`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${otherToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "done" }),
      });
      assert.equal(forbiddenRes.status, 403);

      const badStatusRes = await fetch(`${baseUrl}/api/tasks/10`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "invalid_status" }),
      });
      assert.equal(badStatusRes.status, 400);

      const ownerAssignOtherRes = await fetch(`${baseUrl}/api/tasks/10`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ assigneeId: 2 }),
      });
      assert.equal(ownerAssignOtherRes.status, 403);

      const ownerRes = await fetch(`${baseUrl}/api/task/10`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "done", title: "Updated", assigneeId: 1 }),
      });
      assert.equal(ownerRes.status, 200);
      const ownerBody = await ownerRes.json();
      assert.equal(ownerBody.task.status, "done");
      assert.equal(ownerBody.task.title, "Updated");
      assert.equal(ownerBody.task.assigneeId, 1);

      const adminAssignRes = await fetch(`${baseUrl}/api/tasks/10`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${adminToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "cancelled", assigneeId: 2 }),
      });
      assert.equal(adminAssignRes.status, 200);
      const adminBody = await adminAssignRes.json();
      assert.equal(adminBody.task.assigneeId, 2);
      assert.equal(task.saveCalls, 2);
    });

    it("deletes a task via Sequelize when requested by an admin", async (t) => {
      const task = makeTaskRecord({ id: 10, userId: 1 });
      t.mock.method(Task, "findByPk", async (id) => (id === 10 ? task : null));
      t.mock.method(User, "findByPk", async (id) => {
        if (id === 1) return makeUserRecord({ id: 1, role: "user" });
        if (id === 9) return makeUserRecord({ id: 9, role: "admin" });
        return null;
      });

      const userToken = makeToken({ id: 1, email: "user@example.com" });
      const adminToken = makeToken({ id: 9, email: "admin@example.com" });

      const forbiddenRes = await fetch(`${baseUrl}/api/tasks/10`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${userToken}` },
      });
      assert.equal(forbiddenRes.status, 403);

      const badIdRes = await fetch(`${baseUrl}/api/tasks/abc`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(badIdRes.status, 400);

      const notFoundRes = await fetch(`${baseUrl}/api/tasks/999`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(notFoundRes.status, 404);

      const okRes = await fetch(`${baseUrl}/api/tasks/10`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(okRes.status, 200);
      const body = await okRes.json();
      assert.equal(body.message, "Task deleted successfully");
      assert.equal(task.destroyCalls, 1);
    });
  });
});
