// Flattens a diff tree (see diff.js) into table rows: one row per changed
// value, addressed by its path (e.g. root_block_device[0].volume_size).
// Used by the HTML-table Markdown format.
import {
  highlighted, identifying, identifyingDeleted, isIdentifier, isNullLeaf, literal,
} from "./lines.ts";
import type { Action, DiffNode, LineOptions, Segment } from "./types.ts";

export interface Row {
  path: string;
  action: Action;
  replace: boolean;
  before?: Segment[];
  after?: Segment[];
  // Changed lines of a multi-line string.
  lines?: { action: Action; text: string }[];
}

export interface Rows {
  rows: Row[];
  // Unchanged values left out.
  hidden: number;
}

type Side = "before" | "after";

const sides: Record<Side, "b" | "f"> = { before: "b", after: "f" };

function childPath(path: string, key: string | number | null): string {
  if (typeof key === "number") return `${path}[${key}]`;
  if (key === null || !isIdentifier(key)) return `${path}[${JSON.stringify(key)}]`;
  return path ? `${path}.${key}` : key;
}

// Indexes list elements by their position before (removed) or after (others) the change.
function indexed(children: DiffNode[]): [number, DiffNode][] {
  let before = 0;
  let after = 0;
  return children.map((child) => {
    const index = child.a === "delete" ? before : after;
    if (child.a !== "create") before++;
    if (child.a !== "delete") after++;
    return [index, child] as [number, DiffNode];
  });
}

// One-line text of one side of a value, e.g. { Name = "web", Env = "prod" }.
export function compact(node: DiffNode, side: Side, inJson = false): string {
  const leaf = node[sides[side]];
  if (leaf) return literal(leaf)[1];
  if (node.c === "text") {
    const lines = node.ch!.filter((line) => line.a !== (side === "before" ? "create" : "delete"));
    return JSON.stringify(lines.map((line) => literal((line.f ?? line.b)!)[1]).join("\n"));
  }
  if (!node.ch) return "null";
  const present = node.ch.filter((child) => child.a !== (side === "before" ? "create" : "delete") && !isNullLeaf(child));
  const text = node.c === "array" ?
    `[${present.map((child) => compact(child, side, node.j)).join(", ")}]` :
    `{ ${present.map((child) => `${node.j ? JSON.stringify(child.k) : childPath("", child.k)} = ${compact(child, side, node.j)}`).join(", ")} }`.replace("{  }", "{}");
  return node.j && !inJson ? `jsonencode(${text})` : text;
}

function valueOf(node: DiffNode, side: Side, inJson: boolean): Segment[] {
  const leaf = node[sides[side]];
  return leaf ? [literal(leaf)] : [["str", compact(node, side, inJson)]];
}

function row(path: string, node: DiffNode, replace = false, inJson = false): Row {
  const result: Row = { path, action: node.a, replace: replace || node.r === true };
  if (node.c === "text" && node.a === "update") {
    result.lines = node.ch!.filter((line) => line.a !== "noop")
      .map((line) => ({ action: line.a, text: literal((line.f ?? line.b)!)[1] }));
    return result;
  }
  if (node.a === "update" && !node.ch && node.c !== "text") {
    const before = node.b!;
    const after = node.f!;
    [result.before, result.after] = highlighted(before, after);
    if (before.t === "unk" || before.t === "sens") result.before = [literal(before)];
    if (after.t === "unk" || after.t === "sens") result.after = [literal(after)];
    return result;
  }
  if (node.a !== "create") result.before = valueOf(node, "before", inJson);
  if (node.a !== "delete") result.after = valueOf(node, "after", inJson);
  return result;
}

interface WalkOptions {
  showUnchanged: boolean;
  // Unchanged attributes shown at the top level for context.
  context: Set<string | null>;
  top: boolean;
  replace?: boolean;
}

function walk(node: DiffNode, path: string, out: Rows, options: WalkOptions): Rows {
  const children: [string | number | null, DiffNode][] = node.c === "array" ? indexed(node.ch!) :
    [...node.ch!].sort((x, y) => String(x.k).localeCompare(String(y.k))).map((child) => [child.k, child]);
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

export function changeRows(diff: DiffNode | null | undefined,
  { showUnchanged = false, compactDelete = true }: LineOptions & { compactDelete?: boolean } = {}): Rows {
  const out: Rows = { rows: [], hidden: 0 };
  if (!diff) return out;
  if (diff.c !== "object") {
    out.rows.push(row("value", { ...diff, k: "value" }));
    return out;
  }
  // A created or destroyed object is listed attribute by attribute.
  const whole = diff.a === "create" || diff.a === "delete";
  const children: DiffNode = { ...diff, a: whole ? "update" : diff.a };
  const context = diff.a === "delete" && compactDelete && !showUnchanged ? identifyingDeleted : identifying;
  if (diff.a === "delete" && compactDelete && !showUnchanged) {
    for (const child of [...diff.ch!].sort((x, y) => String(x.k).localeCompare(String(y.k)))) {
      if (isNullLeaf(child)) continue;
      if (context.has(child.k)) out.rows.push(row(String(child.k), child));
      else out.hidden++;
    }
    return out;
  }
  if (whole) {
    for (const child of [...diff.ch!].sort((x, y) => String(x.k).localeCompare(String(y.k)))) {
      if (!isNullLeaf(child)) out.rows.push(row(childPath("", child.k), child));
    }
    return out;
  }
  return walk(children, "", out, { showUnchanged, context, top: true });
}
