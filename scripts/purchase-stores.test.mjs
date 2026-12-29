import test from "node:test";
import assert from "node:assert/strict";
import { mergePurchase, planFor, readDate, readMoney, readStatus, toPurchase } from "./purchase-stores.mjs";

const now = new Date(2026, 11, 29, 16);
const skroutz = {
  n: "261229-8507953", i: ["Αντάπτορας"], k: [], s: ["ordered"], e: ["Δευ, 04 Ιαν - Σάβ, 09 Ιαν"],
  u: "https://www.skroutz.gr/account/ecommerce/orders/261229-8507953?suborder_uuid=a", p: "8,40 €", d: "29/12/2026",
};

test("page expressions are valid JavaScript and leave out finished orders", () => {
  const saved = [
    { store: "skroutz", status: "delivered", order_date: "2026-12-20", order_number: "261220-1111111" },
    { store: "skroutz", status: "ordered", order_date: "2026-12-29", order_number: "261229-4796188" },
  ];
  const plan = planFor(saved, now);
  assert.equal(plan.length, 4);
  for (const { expression } of plan) assert.doesNotThrow(() => new Function(`return ${expression}`));
  assert.match(plan[0].expression, /\["261220-1111111"\],C='261030'/);
});

test("dates are read from English and Greek wording across the new year", () => {
  assert.equal(readDate("Δευ, 04 Ιαν - Σάβ, 09 Ιαν", now), "2027-01-09");
  assert.equal(readDate("27 Σεπτεμβρίου 2026", now), "2026-09-27");
  assert.equal(readDate("5 Μαΐου 2026", now), "2026-05-05");
  assert.equal(readDate("Wed 30 Dec - Sun 10 Jan", now), "2027-01-10");
  assert.equal(readDate("22 Dec, 2026", now), "2026-12-22");
  assert.equal(readDate("Arriving tomorrow", now), "2026-12-30");
  assert.equal(readDate("Arriving Friday", now), "2027-01-01");
  assert.equal(readDate("Dispatched", now), "");
});

test("amounts are read in each store's format", () => {
  assert.deepEqual(readMoney("1.234,56 €"), { cost_cents: 123456, currency: "EUR" });
  assert.deepEqual(readMoney("£1,049.00"), { cost_cents: 104900, currency: "GBP" });
  assert.deepEqual(readMoney("EUR 110.00"), { cost_cents: 11000, currency: "EUR" });
  assert.deepEqual(readMoney("£1,049"), { cost_cents: 104900, currency: "GBP" });
  assert.equal(readMoney("free"), null);
});

test("statuses are not mistaken for delivery", () => {
  assert.equal(readStatus("Delivered 22 December"), "delivered");
  assert.equal(readStatus("Delivery attempted"), "in_transit");
  assert.equal(readStatus("Not yet dispatched"), "ordered");
  assert.equal(readStatus("Out For Delivery"), "out_for_delivery");
  assert.equal(readStatus("Refunded"), "returned");
  assert.equal(readStatus("Arriving tomorrow"), "ordered");
});

test("store rows become purchases and unreadable rows are refused", () => {
  const order = toPurchase("skroutz", skroutz, now);
  assert.equal(order.cost_cents, 840);
  assert.equal(order.order_date, "2026-12-29");
  assert.equal(order.expected_date, "2027-01-09");
  assert.equal(toPurchase("skroutz", { ...skroutz, s: ["delivered", "in_transit"] }, now).status, "in_transit");
  assert.equal(toPurchase("skroutz", { ...skroutz, n: "wrong" }, now), null);
  assert.equal(toPurchase("skroutz", { ...skroutz, p: "" }, now), null);
  const ebay = toPurchase("ebay", {
    n: "22-15574-91649", d: "22 Dec, 2026", p: "£857.50", s: "Tracking available", e: "Was scheduled Tuesday 29 Dec", i: ["Mac"],
    u: "https://www.ebay.co.uk/ship/trk/x", a: "today", c: "UPS", k: "1Z8", v: "Tue 29 Dec12:45pmWe tried to deliver the packageTAVROS",
  }, now);
  assert.equal(ebay.status, "in_transit");
  assert.equal(ebay.expected_date, "2026-12-29");
  assert.equal(ebay.notes, "Latest: UPS: Tue 29 Dec 12:45pm We tried to deliver the package (TAVROS)");
});

test("merging adds once, keeps saved details and never reopens or reverses an order", () => {
  const found = toPurchase("skroutz", { ...skroutz, s: ["in_transit"], k: ["TRACK1"] }, now);
  assert.equal(mergePurchase([], found).method, "POST");
  assert.equal("latest" in mergePurchase([], found).body, false);
  const saved = { ...found, id: 7, item: "My name", cost_cents: 1, status: "ordered", tracking_number: "", notes: "Mine", tracking_url: "" };
  const change = mergePurchase([saved], { ...found, latest: "Hub" });
  assert.deepEqual([change.method, change.id, change.body.status, change.body.item, change.body.cost_cents, change.body.tracking_number, change.body.notes],
    ["PUT", 7, "in_transit", "My name", 1, "TRACK1", "Mine · Latest: Hub"]);
  assert.equal(mergePurchase([{ ...saved, ...change.body }], { ...found, latest: "Hub" }), null);
  assert.equal(mergePurchase([{ ...saved, status: "delivered" }], found), null);
  const done = mergePurchase([{ ...saved, notes: "Mine · Latest: Hub" }], { ...found, status: "delivered", latest: "Left" });
  assert.deepEqual([done.body.status, done.body.notes], ["delivered", "Mine"]);
  assert.equal(mergePurchase([{ ...found, id: 7, status: "shipped" }], { ...found, status: "ordered" }), null);
});
