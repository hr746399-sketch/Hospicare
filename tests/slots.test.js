import { test } from "node:test";
import assert from "node:assert/strict";
import { slots, days } from "../Server-Side/data.js";
const d = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
const day = days[new Date(d).getUTCDay()];
test("Half-hour slots respect closing time and overlapping shifts", () => {
  const shift = { day, startTime: "09:00", endTime: "10:00" };
  assert.deepEqual(slots({ availableSlots: [shift, shift] }, d), [
    "09:00",
    "09:30",
  ]);
});
test("Closed doctors have no availability", () =>
  assert.deepEqual(slots({ availableSlots: [] }, d), []));
test("Lab hours and booking window", () => {
  assert.equal(slots({}, d).length, 16);
  assert.deepEqual(slots({}, "2020-01-01"), []);
  assert.deepEqual(slots({}, "2100-01-01"), []);
});
