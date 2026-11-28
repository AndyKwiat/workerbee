import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store, turnCost } from "./db";

test("usage samples are stored per window and filtered by time", () => {
  const store = new Store(":memory:");
  store.recordUsage("claude", "2026-11-01T00:00:00.000Z", [
    { key: "five_hour", used: 10, resets_at: "2026-11-01T03:00:00Z" },
    { key: "seven_day", used: 40 },
  ]);
  store.recordUsage("claude", "2026-11-02T00:00:00.000Z", [{ key: "five_hour", used: 20 }]);
  expect(store.usageSamples("claude", "2026-01-01T00:00:00Z").length).toBe(3);
  const late = store.usageSamples("claude", "2026-11-01T12:00:00Z");
  expect(late).toEqual([{ ts: "2026-11-02T00:00:00.000Z", harness: "claude", key: "five_hour", used: 20, resets_at: null }]);
  expect(store.usageSamples("other", "2026-01-01T00:00:00Z")).toEqual([]);
});

test("turns record start = end - duration; first open backfills from turn_end events without fork duplicates", () => {
  const path = join(mkdtempSync(join(tmpdir(), "wb-")), "t.db");
  const a = new Store(path);
  a.recordTurn({ session_id: "x", ended_at: "2026-11-01T00:01:00.000Z", duration_ms: 60_000, ok: true, cost_usd: 0.5 });
  expect(a.turns("2026-01-01T00:00:00Z")[0]).toMatchObject({ started_at: "2026-11-01T00:00:00.000Z", duration_ms: 60_000, ok: 1 });

  // simulate an old database: events but no turns table
  a.db.exec("DROP TABLE turns");
  a.db.query("INSERT INTO events (session_id, seq, ts, data) VALUES (?, ?, ?, ?)").run("s1", 1, "2026-11-01T00:00:10.000Z", JSON.stringify({ type: "turn_end", ok: true, duration_ms: 5000 }));
  a.db.query("INSERT INTO events (session_id, seq, ts, data) VALUES (?, ?, ?, ?)").run("s2", 1, "2026-11-01T00:00:10.000Z", JSON.stringify({ type: "turn_end", ok: true, duration_ms: 5000 })); // fork copy
  a.db.query("INSERT INTO events (session_id, seq, ts, data) VALUES (?, ?, ?, ?)").run("s1", 2, "2026-11-01T00:00:20.000Z", JSON.stringify({ type: "turn_end", ok: false, error: "process exited" }));
  a.db.close();
  const b = new Store(path);
  const t = b.turns("2026-01-01T00:00:00Z");
  expect(t.length).toBe(1);
  expect(t[0]).toMatchObject({ session_id: "s1", started_at: "2026-11-01T00:00:05.000Z", duration_ms: 5000 });
});

test("turn cost is the rise in the session's running total; a drop means it started over", () => {
  expect(turnCost(5, undefined)).toBe(5);
  expect(turnCost(7.5, 5)).toBe(2.5);
  expect(turnCost(1, 5)).toBe(1); // /clear or a fresh process
  expect(turnCost(undefined, 5)).toBeNull();
  expect(turnCost(0, 5)).toBeNull();
});

test("backfill turns running totals into per-turn costs, also for forks, and fixes old rows once", async () => {
  const path = join(mkdtempSync(join(tmpdir(), "wb-")), "t.db");
  const a = new Store(path);
  const ev = (s: string, seq: number, ts: string, cost: number, dur = 1000) =>
    a.db.query("INSERT INTO events (session_id, seq, ts, data) VALUES (?, ?, ?, ?)").run(s, seq, ts, JSON.stringify({ type: "turn_end", ok: true, duration_ms: dur, cost_usd: cost }));
  a.createSession({ id: "s1", project: "p", harness: "fake", title: "", model: null, effort: null, permission_mode: "default" });
  await Bun.sleep(2);
  a.createSession({ id: "f1", project: "p", harness: "fake", title: "", model: null, effort: null, permission_mode: "default" });
  ev("s1", 1, "2026-11-01T00:00:01.000Z", 2);
  ev("s1", 2, "2026-11-01T00:00:02.000Z", 5);
  ev("f1", 1, "2026-11-01T00:00:01.000Z", 2); // fork copies…
  ev("f1", 2, "2026-11-01T00:00:02.000Z", 5);
  ev("f1", 3, "2026-11-01T00:00:03.000Z", 6); // …then its own turn continues from the copied total
  // a build that stored running totals, before the fix
  a.db.query("INSERT INTO turns (session_id, started_at, ended_at, duration_ms, ok, cost_usd) VALUES ('s1', 'x', 'x', 1, 1, 99)").run();
  a.db.query("DELETE FROM kv WHERE k = 'turns:per_turn_cost'").run();
  a.db.close();
  const b = new Store(path);
  expect(b.turns("2026-01-01T00:00:00Z").map((t) => [t.session_id, t.cost_usd])).toEqual([["s1", 2], ["s1", 3], ["f1", 1]]);
  expect(b.previousCostTotal("f1", 4)).toBe(6);
});
