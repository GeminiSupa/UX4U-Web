// Run with: npm test (Node 22.18 or newer reads the TypeScript files directly).
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { AREA_GROUPS, AREAS, can, cleanPermissions, levelOf, permissionsFromEntries, projectHref, visibleAreas } from "../src/lib/access.ts";

const member = (permissions) => ({ role: "member", permissions: cleanPermissions(permissions) });
const ids = (user) => visibleAreas(user).map((area) => area.id);

test("every page has one line, a known group and a real page behind it", () => {
  assert.equal(new Set(AREAS.map((area) => area.id)).size, AREAS.length);
  assert.equal(new Set(AREAS.map((area) => area.href)).size, AREAS.length);
  for (const area of AREAS) {
    assert.ok(AREA_GROUPS.includes(area.group), area.id);
    const file = `src/app/dashboard/(panel)${area.href.replace("/dashboard", "")}/page.tsx`;
    assert.ok(existsSync(file), area.href);
    assert.ok(readFileSync(file, "utf8").includes(`requireArea("${area.id}", "view")`), `${file} checks its own access`);
  }
});

test("people saved before the pages were split keep what they had", () => {
  assert.deepEqual(ids(member({ leads: "view" })), ["sales", "opportunities", "leads"]);
  assert.deepEqual(ids(member({ leads: "edit" })), ["sales", "opportunities", "leads", "phone"]);
  assert.deepEqual(ids(member({ inquiries: "edit" })), ["inquiries", "phone"]);
  assert.deepEqual(ids(member({ inquiries: "view" })), ["inquiries"]);
  assert.deepEqual(ids(member({ tasks: "view" })), ["tasks", "work_projects", "feed", "updates", "timesheets"]);
  assert.equal(levelOf(member({ tasks: "edit" }), "timesheets"), "edit");
  assert.equal(levelOf(member({ careers: "view" }), "applicants"), "view");
  assert.equal(levelOf(member({ posts: "view" }), "autopilot"), "view");
});

test("a page can be withheld or given on its own", () => {
  const seller = member({ leads: "edit", sales: "none", phone: "none" });
  assert.deepEqual(ids(seller), ["opportunities", "leads"]);
  assert.deepEqual(ids(member({ sales: "view" })), ["sales"]);
  assert.equal(can(member({ sales: "view" }), "sales", "edit"), false);
  assert.deepEqual(ids(member({ timesheets: "view" })), ["timesheets"]);
});

test("saving the form with everything off leaves nothing", () => {
  const form = AREAS.map((area) => [`perm_${area.id}`, "none"]);
  assert.deepEqual(ids({ role: "member", permissions: permissionsFromEntries(form) }), []);
});

test("saving what the form shows changes nothing", () => {
  const before = member({ leads: "edit", tasks: "view", careers: "view" });
  const after = { role: "member", permissions: permissionsFromEntries(AREAS.map((area) => [`perm_${area.id}`, levelOf(before, area.id)])) };
  for (const area of AREAS) assert.equal(levelOf(after, area.id), levelOf(before, area.id), area.id);
});

test("owners open everything, strangers nothing", () => {
  assert.equal(ids({ role: "owner", permissions: {} }).length, AREAS.length);
  assert.deepEqual(ids(null), []);
  assert.deepEqual(cleanPermissions({ leads: "admin", nothing: "edit" }), {});
});

test("project links stay on pages the person may open", () => {
  assert.equal(projectHref(member({ tasks: "view" }), "1"), "/dashboard/tasks?project=1");
  assert.equal(projectHref(member({ work_projects: "edit" }), "1"), "/dashboard/tasks/projects");
});
