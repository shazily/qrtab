import { test } from "node:test";
import { strict as assert } from "node:assert";
import { applyCartChanges, matchingCartLine } from "./cart-changes";
test("rapid review taps accumulate and removal clears the last quantity", () => {
  const line = {id:"persisted",menu_item_id:"dish",quantity:1};
  const changes = [1,1,-1].map((delta,i) => ({id:String(i),menu_item_id:"dish",delta}));
  assert.equal(applyCartChanges([line],changes)[0]?.quantity,2);
  assert.deepEqual(applyCartChanges([line],[{id:"remove",menu_item_id:"dish",delta:-1}]),[]);
  assert.equal(line.quantity,1);
});
test("review changes target only the selected variant, including after optimistic id replacement", () => {
  const lines=[{id:"real-small",menu_item_id:"dish",variant_name:"Small",quantity:1},{id:"real-large",menu_item_id:"dish",variant_name:"Large",quantity:2}];
  const change={id:"pending",menu_item_id:"dish",variant_name:"Large",delta:-1};
  assert.equal(matchingCartLine(lines,change)?.id,"real-large");
  assert.deepEqual(applyCartChanges(lines,[change]).map(l=>l.quantity),[1,1]);
});