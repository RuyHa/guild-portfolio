import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialEvents,
  recurring,
  rules,
  validEvent,
} from "../src/lib/calendar.ts";
test("confirmed seed dates are valid and non-recurring", () => {
  assert.equal(initialEvents.length, 6);
  assert.ok(initialEvents.every(validEvent));
});
test("calendar includes trailing grid dates and crosses months", () => {
  const events = recurring("2026-11", rules);
  const event = events.find((e) => e.start === "2026-12-10T12:00");
  assert.equal(event?.end, "2026-12-14T21:59");
  assert.equal(event?.verified, false);
  assert.equal(
    events.find((e) => e.start === "2026-11-19T12:00")?.verified,
    true,
  );
  assert.equal(
    recurring("2026-08", rules).find((e) => e.start === "2026-08-06T12:00")
      ?.verified,
    false,
  );
});
test("rejects nonexistent dates and backwards intervals", () => {
  const e = initialEvents[0];
  assert.equal(validEvent({ ...e, start: "2026-02-30T12:00" }), false);
  assert.equal(validEvent({ ...e, end: "2026-11-31T12:00" }), false);
  assert.equal(validEvent({ ...e, end: e.start }), false);
  assert.equal(validEvent({ ...e, start: "2026-11-06T25:00" }), false);
  assert.equal(
    validEvent({ ...e, start: "2028-02-29T12:00", end: "2028-03-01T12:00" }),
    true,
  );
});

test('multi-day bars span cells, split at week boundaries and avoid collisions', async () => {
 const {weekSegments}=await import('../src/lib/calendar.ts');
 const dates=['2026-11-08','2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13','2026-11-14'];
 const bars=weekSegments(dates,[...initialEvents,...recurring('2026-11',rules)]);
 const boss=bars.find(b=>b.event.start==='2026-11-06T12:00')!;
 assert.equal(boss.start,0); assert.equal(boss.end,3);
 assert.equal(boss.continuesBefore,true); assert.equal(boss.continuesAfter,false);
 const next=bars.find(b=>b.event.start==='2026-11-13T12:00')!;
 assert.equal(next.start,5); assert.equal(next.end,6); assert.equal(next.continuesAfter,true);
 for(const a of bars)for(const b of bars)if(a!==b&&a.lane===b.lane)assert.ok(a.end<b.start||b.end<a.start);
});
