import test from "node:test";
import assert from "node:assert/strict";

import { getEffectiveReservationPolicy } from "../utils/reservationPolicy.js";

test("reservationPolicy", async (t) => {
  // Save and restore env vars
  const savedEnv = { ...process.env };

  function resetEnv() {
    delete process.env.DEFAULT_RESERVATION_ENABLED;
    delete process.env.DEFAULT_RESERVATION_TOKEN_REQUIRED;
    delete process.env.PAYMENT_CURRENCY;
    delete process.env.BOOKING_TOKEN_AMOUNT;
    delete process.env.STRIPE_SECRET_KEY;
  }

  await t.test("defaults: enabled, no token required, pkr, stripe not configured", () => {
    resetEnv();
    const policy = getEffectiveReservationPolicy({});
    assert.equal(policy.enabled, true);
    assert.equal(policy.tokenRequired, false);
    assert.equal(policy.tokenAmountMinor, 0);
    assert.equal(policy.currency, "pkr");
    assert.equal(policy.paymentsEnabled, false);
    assert.equal(policy.provider, "none");
    assert.equal(policy.stripeConfigured, false);
  });

  await t.test("respects property-level enabled=false override", () => {
    resetEnv();
    const property = { reservation: { enabled: false } };
    const policy = getEffectiveReservationPolicy(property);
    assert.equal(policy.enabled, false);
  });

  await t.test("respects property-level enabled=true override", () => {
    resetEnv();
    process.env.DEFAULT_RESERVATION_ENABLED = "false";
    const property = { reservation: { enabled: true } };
    const policy = getEffectiveReservationPolicy(property);
    assert.equal(policy.enabled, true);
  });

  await t.test("env DEFAULT_RESERVATION_ENABLED=false disables when no property override", () => {
    resetEnv();
    process.env.DEFAULT_RESERVATION_ENABLED = "false";
    const policy = getEffectiveReservationPolicy({});
    assert.equal(policy.enabled, false);
  });

  await t.test("tokenRequired from property override", () => {
    resetEnv();
    process.env.BOOKING_TOKEN_AMOUNT = "500000";
    const property = { reservation: { tokenRequired: true, tokenAmountMinor: 100000 } };
    const policy = getEffectiveReservationPolicy(property);
    assert.equal(policy.tokenRequired, true);
    assert.equal(policy.tokenAmountMinor, 100000);
  });

  await t.test("tokenRequired from env override", () => {
    resetEnv();
    process.env.DEFAULT_RESERVATION_TOKEN_REQUIRED = "true";
    process.env.BOOKING_TOKEN_AMOUNT = "250000";
    const policy = getEffectiveReservationPolicy({});
    assert.equal(policy.tokenRequired, true);
    assert.equal(policy.tokenAmountMinor, 250000);
  });

  await t.test("tokenAmountMinor is 0 when tokenRequired is false", () => {
    resetEnv();
    process.env.BOOKING_TOKEN_AMOUNT = "500000";
    const property = { reservation: { tokenRequired: false } };
    const policy = getEffectiveReservationPolicy(property);
    assert.equal(policy.tokenAmountMinor, 0);
  });

  await t.test("currency from property override", () => {
    resetEnv();
    const property = { reservation: { currency: "USD" } };
    const policy = getEffectiveReservationPolicy(property);
    assert.equal(policy.currency, "usd");
  });

  await t.test("currency from env override", () => {
    resetEnv();
    process.env.PAYMENT_CURRENCY = "EUR";
    const policy = getEffectiveReservationPolicy({});
    assert.equal(policy.currency, "eur");
  });

  await t.test("stripe configured when valid key present", () => {
    resetEnv();
    process.env.STRIPE_SECRET_KEY = "sk_test_abc123";
    const policy = getEffectiveReservationPolicy({});
    assert.equal(policy.stripeConfigured, true);
    assert.equal(policy.paymentsEnabled, true);
    assert.equal(policy.provider, "stripe");
  });

  await t.test("stripe not configured for placeholder key", () => {
    resetEnv();
    process.env.STRIPE_SECRET_KEY = "REPLACE_ME";
    const policy = getEffectiveReservationPolicy({});
    assert.equal(policy.stripeConfigured, false);
    assert.equal(policy.paymentsEnabled, false);
  });

  await t.test("handles null property gracefully", () => {
    resetEnv();
    const policy = getEffectiveReservationPolicy(null);
    assert.equal(policy.enabled, true);
    assert.equal(policy.currency, "pkr");
  });

  await t.test("handles undefined property gracefully", () => {
    resetEnv();
    const policy = getEffectiveReservationPolicy(undefined);
    assert.equal(policy.enabled, true);
  });

  // Restore env
  Object.keys(process.env).forEach((k) => {
    if (!(k in savedEnv)) delete process.env[k];
  });
  Object.assign(process.env, savedEnv);
});
