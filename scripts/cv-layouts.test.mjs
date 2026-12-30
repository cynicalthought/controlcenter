import assert from "node:assert/strict";
import test from "node:test";
import { parseLayout } from "./cv-layouts.mjs";

const page = body => `<section class="cvp" style="width:595.3pt;height:841.9pt">${body}</section>`;

test("reads page size and count, and links images", () => {
  const layout = parseLayout(page("<p>Name</p>{{icon:phone}}") + page("<p>Two</p>"), "cv");
  assert.equal(layout.pages, 2);
  assert.equal(layout.width, 595.3);
  assert.equal(layout.height, 841.9);
  assert.deepEqual(layout.images, ["phone.png"]);
  assert.match(layout.html, /<img src="\/cv-files\/phone\.png" alt="">/);
});

test("refuses code, unknown marks and empty layouts", () => {
  for (const body of ["<script>1</script>", '<p onclick="x()">a</p>', '<a href="javascript:x">a</a>', "{{portrait}}", "\uFFFD"]) {
    assert.throws(() => parseLayout(page(body), "cv"));
  }
  assert.throws(() => parseLayout("<p>Name</p>", "cv"));
});
