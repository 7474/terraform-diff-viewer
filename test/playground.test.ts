import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { prepareInput } from "../demo/prepare-input.ts";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8");

test("accepts plan and apply JSON and text, with an optional plan", () => {
  for (const name of ["terraform-data-plan.json", "text-plan.txt"]) {
    assert.ok(prepareInput(fixture(name), "").resources.length > 0, name);
  }
  for (const name of ["apply.jsonl", "apply.txt"]) {
    const input = fixture(name);
    assert.ok(prepareInput(input, "").apply, name);
    const withPlan = prepareInput(input, fixture("text-plan.json"));
    assert.equal(withPlan.apply?.planSource, "plan");
  }
  assert.equal(prepareInput("\x1b[32mNo changes.\x1b[0m Your infrastructure matches the configuration.", "").resources.length, 0);
});

test("rejects empty or unrecognized input and invalid optional plans", () => {
  assert.throws(() => prepareInput(" ", ""), /入力してください/);
  assert.throws(() => prepareInput("not a terraform plan", ""), /認識できません/);
  assert.throws(() => prepareInput("{invalid", ""), SyntaxError);
  assert.throws(() => prepareInput(fixture("apply.jsonl"), "not a plan"), /認識できません/);
});
