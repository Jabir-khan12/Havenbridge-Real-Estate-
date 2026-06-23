import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);

import User from "../models/User.js";
import Property from "../models/Property.js";
import Favorite from "../models/Favorite.js";

import {
  addFavorite,
  removeFavoriteByProperty,
  listMyFavorites,
  listMyFavoriteIds,
} from "../controllers/favoriteController.js";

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

let replset;

test("favorite controller", async (t) => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replset.getUri();
  await mongoose.connect(uri, { dbName: "test" });

  let user, property1, property2;

  await t.test("setup: create user and properties", async () => {
    user = await User.create({ name: "User", email: "user@example.com", password: "pass1234", role: "customer" });

    property1 = await Property.create({
      title: "Approved Property",
      description: "Good",
      price: 5000000,
      area: 10,
      location: "Islamabad",
      type: "house",
      status: "available",
      createdBy: user._id,
      approval: { status: "approved", reviewedBy: user._id, reviewedAt: new Date() },
    });

    property2 = await Property.create({
      title: "Another Property",
      description: "Also good",
      price: 3000000,
      area: 8,
      location: "Lahore",
      type: "apartment",
      status: "available",
      createdBy: user._id,
      approval: { status: "approved", reviewedBy: user._id, reviewedAt: new Date() },
    });
  });

  await t.test("addFavorite: returns 400 for missing propertyId", async () => {
    const req = { body: {}, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("addFavorite: returns 400 for invalid objectId", async () => {
    const req = { body: { propertyId: "invalid-id" }, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("addFavorite: returns 404 for non-existent property", async () => {
    const req = { body: { propertyId: new mongoose.Types.ObjectId().toString() }, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("addFavorite: returns 404 for unapproved property", async () => {
    const unapproved = await Property.create({
      title: "Pending",
      description: "Not approved",
      price: 1000000,
      area: 5,
      location: "Karachi",
      type: "house",
      status: "available",
      createdBy: user._id,
      approval: { status: "pending" },
    });

    const req = { body: { propertyId: unapproved._id.toString() }, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("addFavorite: adds a property to favorites", async () => {
    const req = { body: { propertyId: property1._id.toString() }, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(String(res.body.property), String(property1._id));
    assert.equal(String(res.body.user), String(user._id));
  });

  await t.test("addFavorite: duplicate is idempotent (returns 200)", async () => {
    // Manually create to guarantee uniqueness constraint exists
    await Favorite.collection.createIndex({ user: 1, property: 1 }, { unique: true });

    const req = { body: { propertyId: property1._id.toString() }, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(String(res.body.property), String(property1._id));
  });

  await t.test("addFavorite: can favorite multiple properties", async () => {
    const req = { body: { propertyId: property2._id.toString() }, user };
    const res = mockRes();
    await addFavorite(req, res);
    assert.equal(res.statusCode, 201);
  });

  await t.test("listMyFavoriteIds: returns all favorited property IDs", async () => {
    const req = { user };
    const res = mockRes();
    await listMyFavoriteIds(req, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body.propertyIds));
    assert.ok(res.body.propertyIds.length >= 2);
    assert.ok(res.body.propertyIds.includes(String(property1._id)));
    assert.ok(res.body.propertyIds.includes(String(property2._id)));
  });

  await t.test("listMyFavorites: returns paginated favorites", async () => {
    const req = { user, query: { page: "1", limit: "10" } };
    const res = mockRes();
    await listMyFavorites(req, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body.items));
    assert.ok(res.body.items.length >= 2);
    assert.equal(res.body.page, 1);
    assert.equal(res.body.limit, 10);
    assert.ok(res.body.total >= 2);
  });

  await t.test("listMyFavorites: respects pagination limits", async () => {
    const req = { user, query: { page: "1", limit: "1" } };
    const res = mockRes();
    await listMyFavorites(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.items.length, 1);
    assert.equal(res.body.limit, 1);
  });

  await t.test("removeFavoriteByProperty: returns 400 for invalid propertyId", async () => {
    const req = { params: { propertyId: "bad" }, user };
    const res = mockRes();
    await removeFavoriteByProperty(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("removeFavoriteByProperty: removes favorite successfully", async () => {
    const req = { params: { propertyId: property1._id.toString() }, user };
    const res = mockRes();
    await removeFavoriteByProperty(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.deleted, 1);
  });

  await t.test("removeFavoriteByProperty: removing non-existent is idempotent", async () => {
    const req = { params: { propertyId: property1._id.toString() }, user };
    const res = mockRes();
    await removeFavoriteByProperty(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.deleted, 0);
  });

  // Cleanup
  await mongoose.disconnect();
  await replset.stop();
});
