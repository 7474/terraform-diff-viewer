import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { preparePlan } from "../src/index.js";
import { renderInteractiveHtml, renderStaticHtml } from "../src/html.js";

const resource = (address, actions, extra = {}) => ({
  address, change: { actions, before: null, after: {}, ...extra },
});

test("counts changes, including imports, removals and replacements", () => {
  const data = preparePlan({ resource_changes: [
    resource("create", ["create"]),
    resource("update", ["update"]),
    resource("delete", ["delete"]),
    resource("import", ["no-op"], { importing: { id: "id" } }),
    resource("remove", ["forget"]),
    resource("replacement", ["delete", "create"]),
    resource("unchanged", ["no-op"]),
    resource("read", ["read"]),
  ] });
  assert.deepEqual(data.counts, { create: 2, update: 1, delete: 2, import: 1, forget: 1, replace: 1, read: 1 });
  assert.equal(data.resources.length, 7);
  assert.deepEqual(data.resources.find((r) => r.address === "replacement").kinds, ["create", "delete", "replace"]);
  assert.throws(() => preparePlan({ resource_changes: {} }), /resource_changes/);
});

test("masks sensitive values and includes nested unknown values", () => {
  const plan = { resource_changes: [resource("test", ["update"], {
    before: { secret: "before-secret", nested: [{ password: "array-secret" }] },
    before_sensitive: { secret: true, nested: [{ password: true }] },
    after: { secret: "after-secret", nested: [{ value: "visible" }] },
    after_sensitive: { secret: true },
    after_unknown: { nested: [{ id: true }], later: true },
  })] };
  const data = preparePlan(plan);
  assert.deepEqual(data.resources[0].after, {
    secret: "(sensitive value)", nested: [{ value: "visible", id: "(known after apply)" }], later: "(known after apply)",
  });
  for (const html of [renderStaticHtml(plan), renderInteractiveHtml(plan)]) {
    for (const secret of ["before-secret", "array-secret", "after-secret"]) assert.ok(!html.includes(secret));
    assert.match(html, /sensitive value/);
    assert.match(html, /known after apply/);
  }
});

test("escapes untrusted addresses and values in both HTML formats", () => {
  const attack = "</script><script>alert(1)</script>";
  const plan = { resource_changes: [resource(attack, ["create"], { after: { value: attack } })] };
  for (const html of [renderStaticHtml(plan), renderInteractiveHtml(plan)]) {
    assert.ok(!html.includes(attack));
    assert.match(html, /&lt;\/script&gt;/);
  }
});

test("CLI reads standard input and emits a static fragment", () => {
  const input = JSON.stringify({ resource_changes: [resource("example", ["create"])] });
  const html = execFileSync(process.execPath, ["src/cli.js", "--format", "static"], { input, encoding: "utf8" });
  assert.match(html, /Create: example/);
  assert.doesNotMatch(html, /<script/);
});
