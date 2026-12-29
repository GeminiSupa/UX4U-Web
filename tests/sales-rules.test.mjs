// Run with: npm test (Node 22.18 or newer reads the TypeScript file directly).
import assert from "node:assert/strict";
import test from "node:test";
import {
  allowedToday, asksToStop, chooseAngle, companyDomain, domainCountry, inOfficeHours, isCompanySite, looksAutomatic, needsPerson, nextOfficeTime,
  pickEmail, problemsIn, quoteIsReal, readBounce, refusesOffers, ruleFor, tooManyBounces, validZone, withFooter, withoutSignOff
} from "../src/lib/sales/shared.ts";

test("one company is one domain", () => {
  assert.equal(companyDomain("https://www.shop.example.co.uk/about"), "example.co.uk");
  assert.equal(companyDomain("blog.acme.com"), "acme.com");
  assert.equal(companyDomain("https://one.myshopify.com"), "one.myshopify.com");
  assert.equal(companyDomain("http://127.0.0.1/"), "");
  assert.equal(companyDomain("not a site"), "");
  assert.equal(isCompanySite("facebook.com"), false);
});

test("picks a published general or personal address and nothing else", () => {
  const at = (...emails) => emails.map((email) => ({ email, page: "p" }));
  assert.equal(pickEmail(at("careers@a.com", "info@a.com", "x@designer.io"), "a.com").email, "info@a.com");
  assert.equal(pickEmail(at("info@a.com", "sara@a.com"), "a.com", "Sara Khan").email, "sara@a.com");
  assert.equal(pickEmail(at("smallshop@gmail.com"), "a.com").email, "smallshop@gmail.com");
  assert.equal(pickEmail(at("privacy@a.com", "noreply@a.com", "hello@agency.com"), "a.com"), null);
});

test("countries: the strictest one decides, unknown needs a person", () => {
  assert.equal(ruleFor(["US"]), "auto");
  assert.equal(ruleFor(["US", "DE"]), "blocked");
  assert.equal(ruleFor(["GB"]), "person");
  assert.equal(ruleFor(["US", "GB"]), "person");
  assert.equal(ruleFor([""]), "person");
  assert.equal(domainCountry("praxis.de"), "DE");
  assert.equal(domainCountry("shop.co.uk"), "GB");
  assert.equal(domainCountry("startup.io"), "");
});

test("sends only in office hours where the company is", () => {
  const saturday = new Date("2026-12-26T18:00:00Z");
  const next = nextOfficeTime(saturday, "America/Chicago", "US");
  assert.equal(next.toISOString(), "2026-12-28T15:00:00.000Z");
  assert.ok(inOfficeHours(new Date("2026-12-27T07:00:00Z"), "Asia/Riyadh", "SA"), "Sunday is a working day in Riyadh");
  assert.ok(!inOfficeHours(new Date("2027-01-01T07:00:00Z"), "Asia/Riyadh", "SA"), "Friday is not");
  assert.equal(nextOfficeTime(new Date("2026-12-28T00:00:00Z"), "Asia/Kolkata", "IN").toISOString(), "2026-12-28T03:30:00.000Z");
  assert.equal(nextOfficeTime(new Date("2026-12-31T16:00:00Z"), "America/New_York", "US").toISOString(), "2027-01-04T14:00:00.000Z", "New Year and the weekend are skipped");
  assert.equal(validZone("Nowhere/Land", "GB"), "Europe/London");
});

test("starts slowly and stops on failures", () => {
  const now = Date.now();
  assert.equal(allowedToday(20, null, now), 5);
  assert.equal(allowedToday(20, new Date(now - 3 * 86400000).toISOString(), now), 11);
  assert.equal(allowedToday(20, new Date(now - 60 * 86400000).toISOString(), now), 20);
  assert.equal(tooManyBounces(10, 2), false);
  assert.equal(tooManyBounces(30, 3), true);
  assert.equal(tooManyBounces(100, 3), false);
});

test("the checker finds what a careful person would stop", () => {
  const good = "Hi Sara,\n\nYour home page asks patients to call for a visit. Would an online form save your desk some calls?";
  const check = (body, subject = "Booking at Bright Dental", known = "Bright Dental, 14 projects") => problemsIn({ subject, body }, { known, links: ["https://cal.example/omer"], maxWords: 130, first: true });
  assert.deepEqual(check(good), []);
  assert.match(check(`${good} We raised bookings by 40%.`)[0], /number.*40/);
  assert.deepEqual(check(`${good} We built 14 projects.`), []);
  assert.match(check(`${good} See https://evil.example/x`)[0], /link/);
  assert.deepEqual(check(`${good} https://cal.example/omer.`), []);
  assert.match(check(`${good} [your name]`)[0], /gap/);
  assert.match(check(`${good} As discussed, we can start.`)[0], /earlier contact/);
  assert.match(check(good, "Re: your site")[0], /answer/);
  assert.match(check(`${good} Results are guaranteed.`)[0], /advert/);
  const from = (body) => problemsIn({ subject: "Booking at Bright Dental", body }, { known: "Bright Dental", links: [], maxWords: 130, first: true, sender: "Lab Studio (Private) Limited" });
  assert.match(from(good)[0], /Lab Studio is writing/);
  assert.deepEqual(from(`${good} At Lab Studio we build booking forms.`), []);
});

test("a second sign-off is cut, but not the message", () => {
  assert.equal(withoutSignOff("Hi Sara,\n\nWould that help?\n\nBest regards,\nOmer\n", "Omer Farooq"), "Hi Sara,\n\nWould that help?");
  assert.equal(withoutSignOff("Hi,\n\nThanks for asking. Is Monday good?", "Omer Farooq"), "Hi,\n\nThanks for asking. Is Monday good?");
  assert.equal(withoutSignOff("Regards,", ""), "Regards,");
});

test("quotes must be on the page", () => {
  const page = "We’ve served families in Austin — since 1998. Call us to book.";
  assert.ok(quoteIsReal("served families in Austin, since 1998", page));
  assert.ok(!quoteIsReal("served families in Dallas since 1998", page));
  assert.ok(!quoteIsReal("Austin", page));
});

test("obeys a request to stop, and does not see one where there is none", () => {
  for (const text of ["STOP", "stop.", "Please stop", "Unsubscribe", "unsubscribe me please", "Please remove us from your list.", "Do not contact me again!", "Hi,\nplease take me off this.", "stop emailing me", "This is spam", "Stop\n\nJohn Smith\nOwner", "stop, thanks"])
    assert.ok(asksToStop(text), text);
  for (const text of ["Stop by our office any time", "Sounds good, tell me more", "We can't stop talking about it. Call me", "Can you remove the old menu from our site?", "Yes please", "How do I unsubscribe my customers from the newsletter tool?"])
    assert.ok(!asksToStop(text), text);
  assert.ok(!asksToStop("Yes, call me.\n\nOn Mon, Omer wrote:\n> Not for you? Reply \"stop\"\n> stop emailing me"), "words in the quoted email do not count");
});

test("money and contracts go to a person", () => {
  for (const text of ["How much would it cost?", "What are your prices", "€500 ok?", "Send the contract", "GDPR question"]) assert.ok(needsPerson(text), text);
  assert.ok(!needsPerson("Can we talk on Tuesday?"));
});

test("reads delivery reports and automatic replies", () => {
  const hard = readBounce("Content-Type: message/delivery-status\n\nFinal-Recipient: rfc822; Info@Gone.example\nAction: failed\nStatus: 5.1.1\n\nMessage-ID: <abc@out.example>");
  assert.deepEqual([hard.lasting, hard.recipient, hard.ids.includes("<abc@out.example>")], [true, "info@gone.example", true]);
  assert.equal(readBounce("Action: delayed\nStatus: 4.4.1").lasting, false);
  assert.ok(looksAutomatic("Auto-Submitted: auto-replied", "x"));
  assert.ok(!looksAutomatic("Auto-Submitted: no", "Re: Booking"));
  assert.ok(looksAutomatic("", "Out of office: Re: Booking"));
});

test("leaves sites alone that refuse offers", () => {
  assert.ok(refusesOffers("Please, no unsolicited sales emails."));
  assert.ok(refusesOffers("No solicitation."));
  assert.ok(!refusesOffers("Email us for offers and prices."));
});

test("prefers the opening that works, but keeps trying the others", () => {
  const stats = [{ angle: "idea", sent: 60, replied: 20, good: 15 }, { angle: "noticed", sent: 60, replied: 2, good: 0 }, { angle: "similar", sent: 60, replied: 2, good: 1 }, { angle: "question", sent: 60, replied: 2, good: 1 }];
  const picks = Array.from({ length: 400 }, () => chooseAngle(stats));
  assert.ok(picks.filter((pick) => pick === "idea").length > 360);
  assert.equal(new Set(Array.from({ length: 400 }, () => chooseAngle([]))).size, 4);
});

test("every email says who, where the address came from and how to stop", () => {
  const mail = withFooter("Hello", { signer_name: "Omer", signer_title: "Founder", company: "UX4U", postal_address: "I-16/3, Islamabad" }, { language: "xx", email_source: "https://www.a.com/contact/", website: "https://a.com" }, "https://u.example/1");
  for (const part of ["Omer\nFounder, UX4U", "UX4U, I-16/3, Islamabad", "on a.com/contact.", "https://u.example/1"]) assert.ok(mail.includes(part), part);
});
