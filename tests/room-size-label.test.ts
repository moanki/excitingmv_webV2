import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeRoomSizeLabel } from "../lib/room-size-label";

test("square metre labels use sqm with a space after the size", () => {
  for (const value of ["120 m²", "120m²", "120 m2", "120 m^2", "120sqm", " 120 sqm "]) {
    assert.equal(normalizeRoomSizeLabel(value), "120 sqm");
  }
});

test("compound sizes retain their numbers and descriptions", () => {
  assert.equal(normalizeRoomSizeLabel("97 m² (55 m² internal + 42 m² deck)"), "97 sqm (55 sqm internal + 42 sqm deck)");
  assert.equal(normalizeRoomSizeLabel("300–500 m²\nIncluding 25.5m² pool"), "300–500 sqm\nIncluding 25.5 sqm pool");
});

test("missing labels and other units remain unchanged", () => {
  for (const value of [null, undefined, ""]) assert.equal(normalizeRoomSizeLabel(value), "");
  for (const value of ["1,200 sq ft", "120", "Size to be confirmed", "Room2: 120 sqm"]) {
    assert.equal(normalizeRoomSizeLabel(value), value);
  }
});
