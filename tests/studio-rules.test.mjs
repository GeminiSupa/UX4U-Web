// Run with: npm test (Node 22.18 or newer reads the TypeScript file directly).
import assert from "node:assert/strict";
import test from "node:test";
import {
  addDays, cleanUrl, dueWords, fileProblem, isDay, missingParts, mondayOf, moveProblem, nameOf, playerFor, postText, seconds, sectionsFor, studioDay
} from "../src/lib/studio/shared.ts";

test("writers send work for review, only managers approve or reopen", () => {
  assert.equal(moveProblem("idea", "writing", false), "");
  assert.equal(moveProblem("writing", "review", false), "");
  assert.equal(moveProblem("review", "writing", false), "");
  assert.match(moveProblem("writing", "ready", false), /review first/);
  assert.match(moveProblem("review", "posted", false), /review first/);
  assert.match(moveProblem("ready", "writing", false), /reopen/);
  assert.match(moveProblem("posted", "ready", false), /reopen/);
  assert.equal(moveProblem("ready", "posted", false), "");
  assert.equal(moveProblem("posted", "idea", true), "");
});

test("days follow Pakistan time and weeks start on Monday", () => {
  assert.equal(studioDay("2026-12-29T20:00:00Z"), "2026-12-30");
  assert.equal(studioDay("2026-12-29T18:00:00Z"), "2026-12-29");
  assert.equal(mondayOf("2026-12-30"), "2026-12-28");
  assert.equal(mondayOf("2027-01-03"), "2026-12-28");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(isDay("2026-02-30"), false);
  assert.equal(isDay("2026-02-28"), true);
});

test("late only counts while the writer still has it", () => {
  assert.equal(dueWords("2026-12-29", "writing", "2026-12-30").tone, "late");
  assert.equal(dueWords("2026-12-30", "idea", "2026-12-30").text, "Due today");
  assert.equal(dueWords("2026-12-31", "idea", "2026-12-30").text, "Due tomorrow");
  assert.equal(dueWords("2026-12-29", "review", "2026-12-30").tone, "none");
  assert.equal(dueWords(null, "idea", "2026-12-30").text, "");
});

test("reads times the way people write them", () => {
  assert.equal(seconds("0:05"), 5);
  assert.equal(seconds("1:05"), 65);
  assert.equal(seconds("0:03 - 0:06"), 3);
  assert.equal(seconds("1:00:05"), 3605);
  assert.equal(seconds("12"), 12);
  assert.equal(seconds("1m 5s"), 65);
  assert.equal(seconds("1 min"), 60);
  assert.equal(seconds("start"), null);
  assert.equal(seconds(""), null);
});

test("plays sample videos only from known websites", () => {
  assert.equal(playerFor("https://youtu.be/dQw4w9WgXcQ?t=4").src, "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  assert.equal(playerFor("https://www.youtube.com/shorts/abc123XYZ_-").tall, true);
  assert.equal(playerFor("https://m.youtube.com/watch?v=dQw4w9WgXcQ").seek, true);
  assert.equal(playerFor("https://www.tiktok.com/@name/video/7301234567890123456").src, "https://www.tiktok.com/player/v1/7301234567890123456");
  assert.equal(playerFor("https://www.instagram.com/reel/C1abcDEF/?igsh=1").src, "https://www.instagram.com/reel/C1abcDEF/embed/");
  assert.equal(playerFor("https://www.instagram.com/someone/reel/C1abcDEF/").src, "https://www.instagram.com/reel/C1abcDEF/embed/");
  assert.equal(playerFor("https://drive.google.com/file/d/1AbCdEfGhIjKlMn/view").src, "https://drive.google.com/file/d/1AbCdEfGhIjKlMn/preview");
  assert.equal(playerFor("https://vm.tiktok.com/ZM123/"), null);
  assert.equal(playerFor("https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(playerFor('https://youtu.be/"><script>'), null);
  assert.equal(playerFor("not a link"), null);
});

test("links are web addresses only", () => {
  assert.equal(cleanUrl("drive.google.com/x"), "https://drive.google.com/x");
  assert.equal(cleanUrl(" "), "");
  assert.equal(cleanUrl("javascript:alert(1)"), null);
  assert.equal(cleanUrl("data:text/html,hi"), null);
  assert.equal(cleanUrl("hello"), null);
});

const piece = { title: "", kind: "reel", hook: "", outline: "", script: "", caption: "", hashtags: "" };

test("changing the type never hides written work", () => {
  const fields = (list) => list.map((section) => section.field);
  assert.ok(!fields(sectionsFor("post", piece, 0)).includes("scenes"));
  assert.ok(fields(sectionsFor("post", piece, 2)).includes("scenes"));
  assert.ok(fields(sectionsFor("carousel", { ...piece, outline: "x" }, 0)).includes("outline"));
  for (const kind of ["reel", "carousel", "post", "blog"]) {
    const all = fields(sectionsFor(kind, { outline: "x", script: "x", hashtags: "x" }, 1));
    assert.equal(new Set(all).size, all.length);
  }
});

test("reminds about missing parts and names empty slots", () => {
  assert.deepEqual(missingParts(piece, []), ["hook line", "storyboard", "caption"]);
  assert.deepEqual(missingParts({ ...piece, hook: "a", caption: "b" }, [{ words: "hi", visual: "" }]), []);
  assert.equal(nameOf(piece), "Empty reel slot");
});

test("files and captions", () => {
  assert.equal(fileProblem("application/pdf", 1000), "");
  assert.match(fileProblem("video/mp4", 1000), /Drive/);
  assert.match(fileProblem("text/html", 1000), /PDF/);
  assert.match(fileProblem("image/png", 26 * 1024 * 1024), /25 MB/);
  assert.equal(postText({ caption: " Hello ", hashtags: "#a" }), "Hello\n\n#a");
});
