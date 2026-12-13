import { test } from "node:test";
import { strict as assert } from "node:assert";
import { upgradeRequestSchema } from "./ordering-upgrade";
const input = { restaurantId: "812f93d4-6ab2-446c-adb7-51769abfa426", contactName: "Manager", phone: "+971 50 123 4567", tableCount: 10 };
test("upgrade request preserves UAE and KSA phones as E.164", () => {
  assert.equal(upgradeRequestSchema.parse(input).phone, "+971501234567");
  assert.equal(upgradeRequestSchema.parse({ ...input, phone: "00966 50 123 4567" }).phone, "+966501234567");
});
test("upgrade requests reject ambiguous local numbers", () => {
  assert.equal(upgradeRequestSchema.safeParse({ ...input, phone: "0501234567" }).success, false);
});
test("upgrade requests require between one and 1000 tables", () => {
  assert.equal(upgradeRequestSchema.safeParse({ ...input, tableCount: 0 }).success, false);
  assert.equal(upgradeRequestSchema.safeParse({ ...input, tableCount: 1001 }).success, false);
});