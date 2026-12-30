// Run with: npm test (Node 22.18 or newer reads the TypeScript files directly).
import assert from "node:assert/strict";
import test from "node:test";
import { aboutHref, addressesIn, leadStage, movesForward, phoneKeys, stagePatch, toldAbout } from "../src/lib/crm-shared.ts";
import { filesIn, isAutomatic, nameFrom, plainSubject } from "../src/lib/mail-rules.ts";
import { mailSpamReason } from "../src/lib/spam.ts";

test("machines are told apart from people", () => {
  assert.equal(isAutomatic("no-reply@shop.com", ""), true);
  assert.equal(isAutomatic("noreply+123@shop.com", ""), true);
  assert.equal(isAutomatic("news@shop.com", ""), true);
  assert.equal(isAutomatic("sara@shop.com", "List-Unsubscribe: <https://x.y>\r\n"), true);
  assert.equal(isAutomatic("sara@shop.com", "References: <a@b>\r\nAuto-Submitted: auto-replied\r\n"), true);
  assert.equal(isAutomatic("sara@shop.com", "Precedence: bulk\r\n"), true);
  assert.equal(isAutomatic("sara@shop.com", "Auto-Submitted: no\r\nReferences: <a@b>\r\n"), false);
  assert.equal(isAutomatic("newsom@shop.com", ""), false);
  assert.equal(isAutomatic("info@shop.com", ""), false);
});

test("attachments are listed, signature logos are not", () => {
  const files = filesIn({
    type: "multipart/mixed",
    childNodes: [
      { part: "1", type: "multipart/related", childNodes: [{ part: "1.1", type: "text/html", size: 900 }, { part: "1.2", type: "image/png", disposition: "inline", parameters: { name: "logo.png" }, size: 400 }] },
      { part: "2", type: "application/pdf", disposition: "attachment", dispositionParameters: { filename: "../My CV.pdf" }, encoding: "base64", size: 1000 },
      { part: "3", type: "image/jpeg", disposition: "attachment", dispositionParameters: { filename: "photo.jpg" }, size: 10 }
    ]
  });
  assert.deepEqual(files.map((file) => [file.part, file.name, file.size]), [["2", ".._My CV.pdf", 730], ["3", "photo.jpg", 10]]);
  assert.deepEqual(filesIn({ type: "text/plain", size: 10 }), []);
  assert.equal(filesIn({ type: "application/pdf", parameters: { name: "a.pdf" } })[0].part, "1");
  assert.deepEqual(filesIn(undefined), []);
});

test("subjects and names read well", () => {
  assert.equal(plainSubject("Re: FW: re: Website price"), "Website price");
  assert.equal(plainSubject("Regarding the website"), "Regarding the website");
  assert.equal(nameFrom("", "sara.khan@x.com"), "sara.khan");
  assert.equal(nameFrom('"Sara"', "s@x.com"), "Sara");
});

test("an honest email with a signature is not spam", () => {
  const signature = "\n\nSara Khan\nhttps://example.com https://www.linkedin.com/in/sara https://instagram.com/sara";
  assert.equal(mailSpamReason("Sara Khan", "sara@example.com", `Website for my shop\nHello, I need a website for my bakery. What does it cost?${signature}`, ""), "");
  assert.notEqual(mailSpamReason("Sara", "sara@example.com", "Hello, a normal text here.", "X-Spam-Flag: YES\r\n"), "");
});

test("lead stages only move forward by themselves", () => {
  assert.equal(leadStage({ contacted: false, outcome: "" }), "new");
  assert.equal(leadStage({ contacted: true }), "contacted");
  assert.equal(leadStage({ contacted: false, outcome: "won" }), "won");
  for (const stage of ["new", "contacted", "talking", "proposal", "won", "lost"]) assert.equal(leadStage(stagePatch(stage)), stage);
  assert.equal(movesForward("new", "contacted"), true);
  assert.equal(movesForward("proposal", "talking"), false);
  assert.equal(movesForward("won", "talking"), false);
  assert.equal(movesForward("lost", "talking"), false);
  assert.equal(movesForward("talking", "talking"), false);
});

test("one person is found whatever way their details were typed", () => {
  assert.deepEqual(addressesIn("Sara <SARA@x.com>; a@y.co, not-an-address a@y.co"), ["sara@x.com", "a@y.co"]);
  assert.deepEqual(phoneKeys("+92 300 1234567; 0300-1234567, 123"), ["001234567"]);
});

test("an applicant counts as told only for the stage they are in", () => {
  assert.equal(toldAbout({ status: "new", toldStatus: "" }), true);
  assert.equal(toldAbout({ status: "interview", toldStatus: "reviewing" }), false);
  assert.equal(toldAbout({ status: "interview", toldStatus: "interview" }), true);
  assert.equal(toldAbout({ status: "rejected", toldStatus: null }), null);
  assert.equal(aboutHref("lead", "x"), "/dashboard/leads/x");
});
