import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { MongoMemoryReplSet } from "mongodb-memory-server";

mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);

import User from "../models/User.js";
import { protect, adminOnly, staffOnly, staffOrAdmin } from "../middlewares/authMiddleware.js";

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

function mockNext() {
  const next = (err) => { next.called = true; next.err = err; };
  next.called = false;
  next.err = null;
  return next;
}

const JWT_SECRET = "test_jwt_secret_for_auth_middleware";

test("authMiddleware", async (t) => {
  process.env.JWT_SECRET = JWT_SECRET;

  const replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replset.getUri();
  await mongoose.connect(uri, { dbName: "test" });

  let customer, admin, staff;

  await t.test("setup: create users", async () => {
    customer = await User.create({ name: "Customer", email: "customer@example.com", password: "pass1234", role: "customer" });
    admin = await User.create({ name: "Admin", email: "admin@example.com", password: "pass1234", role: "admin" });
    staff = await User.create({ name: "Staff", email: "staff@example.com", password: "pass1234", role: "staff" });
  });

  await t.test("protect: returns 401 if no token provided", async () => {
    const req = { headers: {} };
    const res = mockRes();
    const next = mockNext();
    await protect(req, res, next);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /no token/i);
    assert.equal(next.called, false);
  });

  await t.test("protect: returns 401 for invalid token", async () => {
    const req = { headers: { authorization: "Bearer invalid.token.here" } };
    const res = mockRes();
    const next = mockNext();
    await protect(req, res, next);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /token failed/i);
    assert.equal(next.called, false);
  });

  await t.test("protect: returns 401 if user not found", async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const token = jwt.sign({ id: fakeId.toString() }, JWT_SECRET, { expiresIn: "1h" });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    const next = mockNext();
    await protect(req, res, next);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /not found/i);
  });

  await t.test("protect: succeeds with valid token", async () => {
    const token = jwt.sign({ id: customer._id.toString() }, JWT_SECRET, { expiresIn: "1h" });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    const next = mockNext();
    await protect(req, res, next);
    assert.equal(next.called, true);
    assert.ok(!next.err);
    assert.equal(String(req.user._id), String(customer._id));
  });

  await t.test("protect: rejects token issued before password change", async () => {
    // Issue token, then set passwordChangedAt in the future relative to token iat
    const token = jwt.sign({ id: customer._id.toString(), iat: Math.floor(Date.now() / 1000) - 100 }, JWT_SECRET);
    customer.passwordChangedAt = new Date(); // now is after iat
    await customer.save();

    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    const next = mockNext();
    await protect(req, res, next);
    assert.equal(res.statusCode, 401);
    assert.match(res.body.message, /password changed/i);

    // Reset for other tests
    customer.passwordChangedAt = undefined;
    await customer.save();
  });

  await t.test("adminOnly: allows admin", () => {
    const req = { user: admin };
    const res = mockRes();
    const next = mockNext();
    adminOnly(req, res, next);
    assert.equal(next.called, true);
  });

  await t.test("adminOnly: rejects non-admin", () => {
    const req = { user: customer };
    const res = mockRes();
    const next = mockNext();
    adminOnly(req, res, next);
    assert.equal(res.statusCode, 403);
    assert.equal(next.called, false);
  });

  await t.test("staffOnly: allows staff", () => {
    const req = { user: staff };
    const res = mockRes();
    const next = mockNext();
    staffOnly(req, res, next);
    assert.equal(next.called, true);
  });

  await t.test("staffOnly: rejects non-staff", () => {
    const req = { user: customer };
    const res = mockRes();
    const next = mockNext();
    staffOnly(req, res, next);
    assert.equal(res.statusCode, 403);
    assert.equal(next.called, false);
  });

  await t.test("staffOrAdmin: allows admin", () => {
    const req = { user: admin };
    const res = mockRes();
    const next = mockNext();
    staffOrAdmin(req, res, next);
    assert.equal(next.called, true);
  });

  await t.test("staffOrAdmin: allows staff", () => {
    const req = { user: staff };
    const res = mockRes();
    const next = mockNext();
    staffOrAdmin(req, res, next);
    assert.equal(next.called, true);
  });

  await t.test("staffOrAdmin: rejects customer", () => {
    const req = { user: customer };
    const res = mockRes();
    const next = mockNext();
    staffOrAdmin(req, res, next);
    assert.equal(res.statusCode, 403);
    assert.equal(next.called, false);
  });

  // Cleanup
  await mongoose.disconnect();
  await replset.stop();
});
