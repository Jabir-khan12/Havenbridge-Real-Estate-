import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);

import User from "../models/User.js";
import Property from "../models/Property.js";
import SavedSearch from "../models/SavedSearch.js";
import Notification from "../models/Notification.js";

import {
  createSavedSearch,
  listMySavedSearches,
  updateSavedSearch,
  deleteSavedSearch,
  runSavedSearchNow,
  buildPublicPropertyFilterFromQuery,
} from "../controllers/savedSearchController.js";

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

test("savedSearch controller", async (t) => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replset.getUri();
  await mongoose.connect(uri, { dbName: "test" });

  let user, savedSearchId;

  await t.test("setup: create user and properties", async () => {
    user = await User.create({ name: "Searcher", email: "searcher@example.com", password: "pass1234", role: "customer" });

    // Create some approved properties
    await Property.create({
      title: "Luxury Villa",
      description: "Beautiful villa",
      price: 20000000,
      area: 20,
      location: "Islamabad",
      type: "house",
      status: "available",
      createdBy: user._id,
      approval: { status: "approved", reviewedBy: user._id, reviewedAt: new Date() },
      features: ["Parking", "Garden"],
    });

    await Property.create({
      title: "Budget Apartment",
      description: "Affordable",
      price: 3000000,
      area: 5,
      location: "Lahore",
      type: "apartment",
      status: "available",
      createdBy: user._id,
      approval: { status: "approved", reviewedBy: user._id, reviewedAt: new Date() },
      features: ["Parking"],
    });
  });

  await t.test("createSavedSearch: returns 400 if name is missing", async () => {
    const req = { body: { query: { location: "Islamabad" } }, user };
    const res = mockRes();
    await createSavedSearch(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /name/i);
  });

  await t.test("createSavedSearch: returns 400 for invalid frequency", async () => {
    const req = { body: { name: "Test", query: {}, frequency: "hourly" }, user };
    const res = mockRes();
    await createSavedSearch(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /frequency/i);
  });

  await t.test("createSavedSearch: creates a daily saved search", async () => {
    const req = {
      body: {
        name: "Islamabad Houses",
        query: { location: "Islamabad", type: "house", minPrice: "10000000" },
        frequency: "daily",
      },
      user,
    };
    const res = mockRes();
    await createSavedSearch(req, res);
    assert.equal(res.statusCode, 201);
    assert.ok(res.body._id);
    assert.equal(res.body.name, "Islamabad Houses");
    assert.equal(res.body.frequency, "daily");
    assert.equal(res.body.active, true);
    assert.ok(res.body.nextRunAt);
    savedSearchId = res.body._id;
  });

  await t.test("createSavedSearch: creates an instant saved search", async () => {
    const req = {
      body: { name: "Quick Search", query: { type: "apartment" }, frequency: "instant" },
      user,
    };
    const res = mockRes();
    await createSavedSearch(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.frequency, "instant");
  });

  await t.test("createSavedSearch: creates a weekly saved search", async () => {
    const req = {
      body: { name: "Weekly Check", query: { location: "Lahore" }, frequency: "weekly" },
      user,
    };
    const res = mockRes();
    await createSavedSearch(req, res);
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.frequency, "weekly");
  });

  await t.test("listMySavedSearches: returns all saved searches", async () => {
    const req = { user };
    const res = mockRes();
    await listMySavedSearches(req, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body));
    assert.equal(res.body.length, 3);
  });

  await t.test("updateSavedSearch: returns 400 for invalid id", async () => {
    const req = { params: { id: "bad-id" }, body: { name: "Updated" }, user };
    const res = mockRes();
    await updateSavedSearch(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("updateSavedSearch: returns 404 for non-existent search", async () => {
    const req = { params: { id: new mongoose.Types.ObjectId().toString() }, body: { name: "Updated" }, user };
    const res = mockRes();
    await updateSavedSearch(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("updateSavedSearch: updates name successfully", async () => {
    const req = { params: { id: savedSearchId.toString() }, body: { name: "Updated Name" }, user };
    const res = mockRes();
    await updateSavedSearch(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.name, "Updated Name");
  });

  await t.test("updateSavedSearch: returns 400 if name set to empty", async () => {
    const req = { params: { id: savedSearchId.toString() }, body: { name: "" }, user };
    const res = mockRes();
    await updateSavedSearch(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("updateSavedSearch: updates frequency", async () => {
    const req = { params: { id: savedSearchId.toString() }, body: { frequency: "weekly" }, user };
    const res = mockRes();
    await updateSavedSearch(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.frequency, "weekly");
  });

  await t.test("updateSavedSearch: deactivate and reactivate", async () => {
    const req1 = { params: { id: savedSearchId.toString() }, body: { active: false }, user };
    const res1 = mockRes();
    await updateSavedSearch(req1, res1);
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body.active, false);

    const req2 = { params: { id: savedSearchId.toString() }, body: { active: true }, user };
    const res2 = mockRes();
    await updateSavedSearch(req2, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.active, true);
  });

  await t.test("runSavedSearchNow: returns 400 for invalid id", async () => {
    const req = { params: { id: "bad" }, user };
    const res = mockRes();
    await runSavedSearchNow(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("runSavedSearchNow: returns 404 for non-existent search", async () => {
    const req = { params: { id: new mongoose.Types.ObjectId().toString() }, user };
    const res = mockRes();
    await runSavedSearchNow(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("runSavedSearchNow: executes search and returns results", async () => {
    // Set lastNotifiedAt to the past so properties created in setup count as "new"
    await SavedSearch.findByIdAndUpdate(savedSearchId, { lastNotifiedAt: new Date(0) });

    const req = { params: { id: savedSearchId.toString() }, user };
    const res = mockRes();
    await runSavedSearchNow(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
    assert.ok(typeof res.body.newMatches === "number");
  });

  await t.test("deleteSavedSearch: returns 400 for invalid id", async () => {
    const req = { params: { id: "bad" }, user };
    const res = mockRes();
    await deleteSavedSearch(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("deleteSavedSearch: returns 404 for non-existent search", async () => {
    const req = { params: { id: new mongoose.Types.ObjectId().toString() }, user };
    const res = mockRes();
    await deleteSavedSearch(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("deleteSavedSearch: deletes successfully", async () => {
    const req = { params: { id: savedSearchId.toString() }, user };
    const res = mockRes();
    await deleteSavedSearch(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.ok, true);
  });

  // Cleanup
  await mongoose.disconnect();
  await replset.stop();
});

test("buildPublicPropertyFilterFromQuery: filter construction", async (t) => {
  await t.test("returns empty $and with approval filter for empty query", () => {
    const filter = buildPublicPropertyFilterFromQuery({});
    assert.ok(filter.$and);
    assert.ok(filter.$and.length >= 1);
  });

  await t.test("adds type filter for single type", () => {
    const filter = buildPublicPropertyFilterFromQuery({ type: "house" });
    const typeFilter = filter.$and.find((f) => f.type === "house");
    assert.ok(typeFilter);
  });

  await t.test("adds $in filter for multiple types", () => {
    const filter = buildPublicPropertyFilterFromQuery({ types: "house,apartment" });
    const typeFilter = filter.$and.find((f) => f.type?.$in);
    assert.ok(typeFilter);
    assert.deepEqual(typeFilter.type.$in, ["house", "apartment"]);
  });

  await t.test("adds price range filter", () => {
    const filter = buildPublicPropertyFilterFromQuery({ minPrice: "1000000", maxPrice: "5000000" });
    const priceFilter = filter.$and.find((f) => f.price);
    assert.ok(priceFilter);
    assert.equal(priceFilter.price.$gte, 1000000);
    assert.equal(priceFilter.price.$lte, 5000000);
  });

  await t.test("adds area range filter", () => {
    const filter = buildPublicPropertyFilterFromQuery({ minArea: "5", maxArea: "20" });
    const areaFilter = filter.$and.find((f) => f.area);
    assert.ok(areaFilter);
    assert.equal(areaFilter.area.$gte, 5);
    assert.equal(areaFilter.area.$lte, 20);
  });

  await t.test("adds location regex filter", () => {
    const filter = buildPublicPropertyFilterFromQuery({ location: "Islamabad" });
    const locFilter = filter.$and.find((f) => f.location);
    assert.ok(locFilter);
    assert.ok(locFilter.location instanceof RegExp);
  });

  await t.test("adds featured filter", () => {
    const filter = buildPublicPropertyFilterFromQuery({ featured: "true" });
    const featuredFilter = filter.$and.find((f) => f.featured === true);
    assert.ok(featuredFilter);
  });

  await t.test("adds text search when searchMode is text", () => {
    const filter = buildPublicPropertyFilterFromQuery({ q: "luxury", searchMode: "text" });
    const textFilter = filter.$and.find((f) => f.$text);
    assert.ok(textFilter);
    assert.equal(textFilter.$text.$search, "luxury");
  });

  await t.test("adds regex search for default searchMode", () => {
    const filter = buildPublicPropertyFilterFromQuery({ q: "villa" });
    const rxFilter = filter.$and.find((f) => f.$or && f.$or[0]?.title);
    assert.ok(rxFilter);
  });

  await t.test("adds features filter with $in (any mode)", () => {
    const filter = buildPublicPropertyFilterFromQuery({ features: "Parking,Garden" });
    const featFilter = filter.$and.find((f) => f.features?.$in);
    assert.ok(featFilter);
  });

  await t.test("adds features filter with $all (all mode)", () => {
    const filter = buildPublicPropertyFilterFromQuery({ features: "Parking,Garden", featuresMode: "all" });
    const featFilter = filter.$and.find((f) => f.features?.$all);
    assert.ok(featFilter);
  });

  await t.test("adds bedrooms filter", () => {
    const filter = buildPublicPropertyFilterFromQuery({ minBedrooms: "2", maxBedrooms: "4" });
    const bedFilter = filter.$and.find((f) => f.bedrooms);
    assert.ok(bedFilter);
    assert.equal(bedFilter.bedrooms.$gte, 2);
    assert.equal(bedFilter.bedrooms.$lte, 4);
  });

  await t.test("adds bathrooms filter", () => {
    const filter = buildPublicPropertyFilterFromQuery({ minBathrooms: "1", maxBathrooms: "3" });
    const bathFilter = filter.$and.find((f) => f.bathrooms);
    assert.ok(bathFilter);
    assert.equal(bathFilter.bathrooms.$gte, 1);
    assert.equal(bathFilter.bathrooms.$lte, 3);
  });
});
