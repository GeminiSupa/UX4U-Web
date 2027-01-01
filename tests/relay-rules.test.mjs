// Run with: npm test (Node 22.18 or newer reads the TypeScript files directly).
import assert from "node:assert/strict";
import test from "node:test";
import { cleanNumber, numberChoices, numberProblem, numbersIn, sameNumber, whatsappDigits } from "../src/lib/phone-numbers.ts";
import { deskDayStart } from "../src/lib/time.ts";

test("a local WhatsApp number gets the country code", () => {
  for (const typed of ["0300 1112223", "0300-1112223", "(0300) 1112223", "923001112223", "+92 300 1112223", "0092 300 1112223", "+92 (0)300 1112223", "92 0300 1112223", "0300/1112223"]) {
    assert.equal(cleanNumber("whatsapp", typed), "923001112223", typed);
  }
  assert.equal(cleanNumber("whatsapp", "051 1234567"), "92511234567");
  assert.equal(cleanNumber("whatsapp", "+44 (0)20 7946 0000"), "442079460000");
  assert.equal(cleanNumber("whatsapp", "+1 (415) 555-0100"), "14155550100");
});

test("WhatsApp numbers that cannot be right are refused", () => {
  for (const typed of ["", "12", "hello", "0300 11122", "+92 300 11122233344", "0300 1234567 0300"]) {
    assert.equal(cleanNumber("whatsapp", typed), null, typed);
  }
});

test("a text can go to a local number", () => {
  assert.equal(cleanNumber("sms", "0300 1234567"), "03001234567");
  assert.equal(cleanNumber("sms", "+92 300-1234567"), "+923001234567");
  assert.equal(cleanNumber("sms", "+92 (0)300 1234567"), "+923001234567");
  assert.equal(cleanNumber("sms", "0092 300 1234567"), "+923001234567");
  assert.equal(cleanNumber("sms", "923001234567"), "+923001234567");
  assert.equal(cleanNumber("sms", "12"), null);
  assert.equal(cleanNumber("sms", "1234567890123456"), null);
});

test("two numbers are never joined into one", () => {
  for (const typed of ["0300 1234567, 0321 7654321", "0300 1234567 / 0321 7654321", "0300 1234567; 0321 7654321", "0300 1234567 or 0321 7654321", "0300 1234567\n0321 7654321", "0300 1234567 0321 7654321", "0300-1234567 - 0321-7654321"]) {
    assert.equal(numbersIn(typed).length, 2, typed);
    assert.equal(cleanNumber("sms", typed), null, typed);
    assert.equal(cleanNumber("whatsapp", typed), null, typed);
    assert.match(numberProblem("sms", typed), /one number only/);
    assert.deepEqual(numberChoices("sms", typed), ["03001234567", "03217654321"], typed);
    assert.deepEqual(numberChoices("whatsapp", typed), ["+923001234567", "+923217654321"], typed);
  }
  // Short ones would fit inside fifteen digits together.
  assert.equal(cleanNumber("sms", "1234567, 7654321"), null);
  assert.equal(cleanNumber("sms", "021-34567890/91"), "02134567890");
  assert.doesNotMatch(numberProblem("sms", "12"), /one number only/);
});

test("the choices list each phone once, and skip what is not a number", () => {
  assert.deepEqual(numberChoices("whatsapp", "923001234567", "0300 1234567; 0321 7654321"), ["+923001234567", "+923217654321"]);
  assert.deepEqual(numberChoices("sms", "0300 1234567, call after 5", "+923001234567"), ["03001234567"]);
  assert.deepEqual(numberChoices("sms", "", "ask at the shop"), []);
  // A choice goes back through the cleaner when it is sent.
  for (const channel of ["sms", "whatsapp"]) {
    for (const choice of numberChoices(channel, "0300 1234567, +44 20 7946 0000")) assert.ok(cleanNumber(channel, choice), choice);
  }
  assert.equal(whatsappDigits("0300 1234567, 0321 7654321"), "923001234567");
  assert.equal(whatsappDigits("none"), "");
});

test("the same phone is recognised however it is written", () => {
  assert.equal(sameNumber("0300 1234567", "+923001234567"), true);
  assert.equal(sameNumber("0300 1234567", "0300 1234568"), false);
  assert.equal(sameNumber("", ""), false);
});

test("the studio's day starts at midnight in Pakistan", () => {
  assert.equal(deskDayStart(new Date("2027-01-01T18:59:00Z")), "2026-12-31T19:00:00.000Z");
  assert.equal(deskDayStart(new Date("2027-01-01T19:00:00Z")), "2027-01-01T19:00:00.000Z");
});
