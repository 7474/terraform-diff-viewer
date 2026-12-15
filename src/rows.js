// Flattens a diff tree (see diff.js) into table rows: one row per changed
// value, addressed by its path (e.g. root_block_device[0].volume_size).
// Used by the HTML-table Markdown format.
import {
  highlighted, identifying, identifyingDeleted, isIdentifier, isNullLeaf, literal,
} from "./lines.js";

const sides = { before: "b", after: "f" };

function childPath(path, key) {
  if (typeof key === "number") return `${path}[${key}]`;
  if (!isIdentifier(key)) return `${path}[${JSON.stringify(key)}]`;
  return path ? `${path}.${key}` : key;
}

// Indexes list elements by their position before (removed) or after (others) the change.
function indexed(children) {
  let before = 0;
  let after = 0;
  return children.map((child) => {
    const index = child.a === "delete" ? before : after;
    if (child.a !== "create") before++;
    if (child.a !== "delete") after++;
    return [index, child];
  });
}

// One-line text of one side of a value, e.g. { Name = "web", Env = "prod" }.
export function compact(node, side, inJson = false) {
  const leaf = node[sides[side]];
  if (leaf) return literal(leaf)[1];
  if (node.c === "text") {
    const lines = node.ch.filter((line) => line.a !== (side === "before" ? "create" : "delete"));
    return JSON.stringify(lines.map((line) => literal(line.f ?? line.b)[1]).join("\n"));
  }
  if (!node.ch) return "null";
  const present = node.ch.filter((child) => child.a !== (side === "before" ? "create" : "delete") && !isNullLeaf(child));
  const text = node.c === "array" ?
    `[${present.map((child) => compact(child, side, node.j)).join(", ")}]` :
    `{ ${present.map((child) => `${node.j ? JSON.stringify(child.k) : childPath("", child.k)} = ${compact(child, side, node.j)}`).join(", ")} }`.replace("{  }", "{}");
  return node.j && !inJson ? `jsonencode(${text})` : text;
}

function valueOf(node, side, inJson) {
  const leaf = node[sides[side]];
  return leaf ? [literal(leaf)] : [["str", compact(node, side, inJson)]];
}

function row(path, node, replace = false, inJson = false) {
  const result = { path, action: node.a, replace: replace || node.r === true };
  if (node.c === "text" && node.a === "update") {
    result.lines = node.ch.filter((line) => line.a !== "noop")
      .map((line) => ({ action: line.a, text: literal(line.f ?? line.b)[1] }));
    return result;
  }
  if (node.a === "update" && !node.ch && node.c !== "text") {
    [result.before, result.after] = highlighted(node.b, node.f);
    if (node.b.t === "unk" || node.b.t === "sens") result.before = [literal(node.b)];
    if (node.f.t === "unk" || node.f.t === "sens") result.after = [literal(node.f)];
    return result;
  }
  if (node.a !== "create") result.before = valueOf(node, "before", inJson);
  if (node.a !== "delete") result.after = valueOf(node, "after", inJson);
  return result;
}

function walk(node, path, out, options) {
  const children = node.c === "array" ? indexed(node.ch) :
    [...node.ch].sort((x, y) => String(x.k).localeCompare(String(y.k))).map((child) => [child.k, child]);
  for (const [key, child] of children) {
    const childKey = childPath(path, key);
    if (child.a === "noop") {
      if (isNullLeaf(child)) continue;
      const context = options.top && options.context.has(child.k);
      if (options.showUnchanged || context) out.rows.push(row(childKey, child, false, node.j === true));
      else out.hidden++;
      continue;
    }
    // Changed containers are opened up; values added or removed as a whole stay on one row.
    const nested = child.ch && child.c !== "text" && child.a === "update" && !child.b && !child.f;
    // A change inside a value that forces replacement also forces it.
    const replace = options.replace || child.r === true;
    if (nested) walk(child, childKey, out, { ...options, top: false, replace });
    else out.rows.push(row(childKey, child, replace, node.j === true));
  }
  return out;
}

export function changeRows(diff, { showUnchanged = false, compactDelete = true } = {}) {
  const out = { rows: [], hidden: 0 };
  if (!diff) return out;
  if (diff.c !== "object") {
    out.rows.push(row("value", { ...diff, k: "value" }));
    return out;
  }
  // A created or destroyed object is listed attribute by attribute.
  const whole = diff.a === "create" || diff.a === "delete";
  const children = { ...diff, a: whole ? "update" : diff.a };
  const context = diff.a === "delete" && compactDelete && !showUnchanged ? identifyingDeleted : identifying;
  if (diff.a === "delete" && compactDelete && !showUnchanged) {
    for (const child of [...diff.ch].sort((x, y) => String(x.k).localeCompare(String(y.k)))) {
      if (isNullLeaf(child)) continue;
      if (context.has(child.k)) out.rows.push(row(child.k, child));
      else out.hidden++;
    }
    return out;
  }
  if (whole) {
    for (const child of [...diff.ch].sort((x, y) => String(x.k).localeCompare(String(y.k)))) {
      if (!isNullLeaf(child)) out.rows.push(row(childPath("", child.k), child));
    }
    return out;
  }
  return walk(children, "", out, { showUnchanged, context, top: true });
}
