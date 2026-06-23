import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

mongoose.set("autoIndex", false);
mongoose.set("autoCreate", false);

import User from "../models/User.js";
import Property from "../models/Property.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";

import {
  createBooking,
  getBookingById,
  getAllBookings,
  getMyBookings,
  updateBooking,
  deleteBooking,
  deleteMyBooking,
  respondToBooking,
  getBookingsForMyProperties,
} from "../controllers/bookingController.js";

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

test("booking controller", async (t) => {
  replset = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replset.getUri();
  await mongoose.connect(uri, { dbName: "test" });

  let seller, buyer, admin, property, bookingId;

  await t.test("setup: create users and property", async () => {
    seller = await User.create({ name: "Seller", email: "seller@example.com", password: "pass1234", role: "customer" });
    buyer = await User.create({ name: "Buyer", email: "buyer@example.com", password: "pass1234", role: "customer" });
    admin = await User.create({ name: "Admin", email: "admin@example.com", password: "pass1234", role: "admin" });

    property = await Property.create({
      title: "Test Property",
      description: "A nice property",
      price: 5000000,
      area: 10,
      location: "Islamabad",
      type: "house",
      status: "available",
      createdBy: seller._id,
      approval: { status: "approved", reviewedBy: admin._id, reviewedAt: new Date() },
    });
  });

  await t.test("createBooking: returns 400 if property or bookingDate missing", async () => {
    const req = { body: {}, user: buyer };
    const res = mockRes();
    await createBooking(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /required/i);
  });

  await t.test("createBooking: returns 404 if property does not exist", async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const req = { body: { property: fakeId, bookingDate: new Date().toISOString() }, user: buyer };
    const res = mockRes();
    await createBooking(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("createBooking: creates a visit booking successfully", async () => {
    const req = {
      body: {
        property: property._id,
        bookingDate: new Date().toISOString(),
        bookingType: "visit",
        contactPhone: "+923001234567",
        notes: "Interested in viewing",
      },
      user: buyer,
    };
    const res = mockRes();
    await createBooking(req, res);
    assert.equal(res.statusCode, 201);
    assert.ok(res.body._id);
    assert.equal(res.body.bookingType, "visit");
    assert.equal(String(res.body.customer), String(buyer._id));
    bookingId = res.body._id;
  });

  await t.test("createBooking: rejects booking for unapproved property", async () => {
    const unapproved = await Property.create({
      title: "Unapproved",
      description: "Pending",
      price: 1000000,
      area: 5,
      location: "Lahore",
      type: "house",
      status: "available",
      createdBy: seller._id,
      approval: { status: "pending" },
    });

    const req = {
      body: { property: unapproved._id, bookingDate: new Date().toISOString() },
      user: buyer,
    };
    const res = mockRes();
    await createBooking(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /not available/i);
  });

  await t.test("createBooking: rejects reservation when reservations disabled", async () => {
    const noReserve = await Property.create({
      title: "No Reserve",
      description: "No reservations",
      price: 2000000,
      area: 5,
      location: "Karachi",
      type: "apartment",
      status: "available",
      createdBy: seller._id,
      approval: { status: "approved", reviewedBy: admin._id, reviewedAt: new Date() },
      reservation: { enabled: false },
    });

    const req = {
      body: { property: noReserve._id, bookingDate: new Date().toISOString(), bookingType: "reserve" },
      user: buyer,
    };
    const res = mockRes();
    await createBooking(req, res);
    assert.equal(res.statusCode, 400);
    assert.match(res.body.message, /disabled/i);
  });

  await t.test("getAllBookings: returns all bookings", async () => {
    const req = {};
    const res = mockRes();
    await getAllBookings(req, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 1);
  });

  await t.test("getBookingById: returns 404 for non-existent booking", async () => {
    const req = { params: { id: new mongoose.Types.ObjectId() } };
    const res = mockRes();
    await getBookingById(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("getBookingById: returns existing booking", async () => {
    const req = { params: { id: bookingId } };
    const res = mockRes();
    await getBookingById(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(String(res.body._id), String(bookingId));
  });

  await t.test("getMyBookings: returns bookings for logged-in customer", async () => {
    const req = { user: buyer };
    const res = mockRes();
    await getMyBookings(req, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 1);
  });

  await t.test("getBookingsForMyProperties: returns bookings for seller", async () => {
    const req = { user: seller };
    const res = mockRes();
    await getBookingsForMyProperties(req, res);
    assert.equal(res.statusCode, 200);
    assert.ok(Array.isArray(res.body));
    assert.ok(res.body.length >= 1);
  });

  await t.test("respondToBooking: seller confirms booking", async () => {
    const req = { params: { id: bookingId }, body: { action: "confirm", notes: "See you soon" }, user: seller };
    const res = mockRes();
    await respondToBooking(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, "confirmed");
    assert.ok(res.body.sellerRespondedAt);
  });

  await t.test("respondToBooking: returns 403 for non-owner", async () => {
    // Create a new booking to test
    const newBooking = await Booking.create({
      property: property._id,
      customer: buyer._id,
      bookingDate: new Date(),
      bookingType: "visit",
    });
    const req = { params: { id: newBooking._id }, body: { action: "confirm" }, user: buyer };
    const res = mockRes();
    await respondToBooking(req, res);
    assert.equal(res.statusCode, 403);
  });

  await t.test("respondToBooking: returns 400 for invalid action", async () => {
    const newBooking = await Booking.create({
      property: property._id,
      customer: buyer._id,
      bookingDate: new Date(),
      bookingType: "visit",
    });
    const req = { params: { id: newBooking._id }, body: { action: "invalid" }, user: seller };
    const res = mockRes();
    await respondToBooking(req, res);
    assert.equal(res.statusCode, 400);
  });

  await t.test("updateBooking: admin updates booking status", async () => {
    const req = { params: { id: bookingId }, body: { status: "completed" }, user: admin };
    const res = mockRes();
    await updateBooking(req, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.status, "completed");
  });

  await t.test("updateBooking: returns 404 for non-existent booking", async () => {
    const req = { params: { id: new mongoose.Types.ObjectId() }, body: { status: "confirmed" }, user: admin };
    const res = mockRes();
    await updateBooking(req, res);
    assert.equal(res.statusCode, 404);
  });

  await t.test("deleteMyBooking: customer can cancel their own booking", async () => {
    const toDelete = await Booking.create({
      property: property._id,
      customer: buyer._id,
      bookingDate: new Date(),
      bookingType: "visit",
    });
    const req = { params: { id: toDelete._id }, user: buyer };
    const res = mockRes();
    await deleteMyBooking(req, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body.message, /cancelled/i);
  });

  await t.test("deleteMyBooking: returns 403 if not the owner", async () => {
    const other = await Booking.create({
      property: property._id,
      customer: seller._id,
      bookingDate: new Date(),
      bookingType: "visit",
    });
    const req = { params: { id: other._id }, user: buyer };
    const res = mockRes();
    await deleteMyBooking(req, res);
    assert.equal(res.statusCode, 403);
  });

  await t.test("deleteBooking: admin deletes booking", async () => {
    const toDelete = await Booking.create({
      property: property._id,
      customer: buyer._id,
      bookingDate: new Date(),
      bookingType: "visit",
    });
    const req = { params: { id: toDelete._id }, user: admin };
    const res = mockRes();
    await deleteBooking(req, res);
    assert.equal(res.statusCode, 200);
    assert.match(res.body.message, /deleted/i);
  });

  await t.test("deleteBooking: returns 404 for non-existent booking", async () => {
    const req = { params: { id: new mongoose.Types.ObjectId() }, user: admin };
    const res = mockRes();
    await deleteBooking(req, res);
    assert.equal(res.statusCode, 404);
  });

  // Cleanup
  await mongoose.disconnect();
  await replset.stop();
});
