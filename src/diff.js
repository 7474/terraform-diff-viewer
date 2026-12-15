// Builds an attribute-level diff tree from a Terraform change representation.
// The tree never contains sensitive values: they are replaced by { t: "sens" } leaves.
//
// Node shape:
//   k   key (string for object members, null for list elements)
//   a   action: "create" | "delete" | "update" | "noop"
//   b,f before / after leaf ({ t: "str" | "num" | "bool" | "null" | "sens" | "unk" | "line", v })
//   c   container kind for composite nodes: "object" | "array" | "text"
//   ch  children (composite nodes)
//   j   true when the value is a JSON-encoded string (rendered as jsonencode(...))
//   r   true when a change of this path forces the resource to be replaced

const isComposite = (value) => value !== null && typeof value === "object";
const isObject = (value) => isComposite(value) && !Array.isArray(value);
const present = (value) => value !== undefined && value !== null;

function deepEqual(left, right) {
  if (left === right) return true;
  if (!isComposite(left) || !isComposite(right)) return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length &&
    leftKeys.every((key) => Object.hasOwn(right, key) && deepEqual(left[key], right[key]));
}

function leaf(value) {
  if (!present(value)) return { t: "null" };
  if (typeof value === "string") return { t: "str", v: value };
  if (typeof value === "number") return { t: "num", v: String(value) };
  if (typeof value === "boolean") return { t: "bool", v: String(value) };
  return { t: "str", v: JSON.stringify(value) };
}

function parseJson(value) {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (!(text.startsWith("{") || text.startsWith("["))) return undefined;
  try {
    const parsed = JSON.parse(text);
    return isComposite(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function lcs(left, right, equal) {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const table = Array.from({ length: rows }, () => new Uint32Array(cols));
  for (let i = left.length - 1; i >= 0; i--) {
    for (let j = right.length - 1; j >= 0; j--) {
      table[i][j] = equal(left[i], right[j]) ? table[i + 1][j + 1] + 1 :
        Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  // Returns runs: { same: [i, j] } or { removed: [i...], added: [j...] }
  const ops = [];
  let i = 0;
  let j = 0;
  let pending = null;
  const flush = () => { if (pending) ops.push(pending); pending = null; };
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && equal(left[i], right[j])) {
      flush();
      ops.push({ same: [i++, j++] });
    } else {
      pending ??= { removed: [], added: [] };
      if (j < right.length && (i >= left.length || table[i][j + 1] >= table[i + 1][j])) pending.added.push(j++);
      else pending.removed.push(i++);
    }
  }
  flush();
  return ops;
}

function similarity(left, right) {
  if (!isObject(left) || !isObject(right)) return 0;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  if (!keys.size) return 1;
  let same = 0;
  for (const key of keys) if (deepEqual(left[key], right[key])) same++;
  return same / keys.size;
}

function textNode(key, before, after, replace) {
  // Like Terraform, show CRLF line endings as plain lines.
  // A final newline ends the last line rather than starting an empty one.
  const lines = (text) => (present(text) ? text.replace(/\r?\n$/, "").split(/\r?\n/) : []);
  const left = lines(before);
  const right = lines(after);
  const ch = [];
  for (const op of lcs(left, right, (x, y) => x === y)) {
    if (op.same) ch.push({ k: null, a: "noop", b: { t: "line", v: left[op.same[0]] }, f: { t: "line", v: right[op.same[1]] } });
    else {
      for (const i of op.removed) ch.push({ k: null, a: "delete", b: { t: "line", v: left[i] } });
      for (const j of op.added) ch.push({ k: null, a: "create", f: { t: "line", v: right[j] } });
    }
  }
  const action = !present(before) ? "create" : !present(after) ? "delete" : before === after ? "noop" : "update";
  return { k: key, a: action, c: "text", ch, r: replace };
}

function containerAction(hasBefore, hasAfter, children) {
  if (!hasBefore) return "create";
  if (!hasAfter) return "delete";
  return children.some((child) => child.a !== "noop") ? "update" : "noop";
}

export function diffValue(key, before, after, options = {}, path = []) {
  const {
    beforeSensitive, afterSensitive, afterUnknown, replacePaths = new Set(), json = false, hiddenCounts,
  } = options;
  const replace = replacePaths.has(JSON.stringify(path)) || undefined;
  const hasBefore = present(before);
  const unknown = afterUnknown === true;
  const hasAfter = unknown || present(after);
  const node = (props) => {
    const result = { k: key, ...props };
    const extra = hiddenCounts?.[JSON.stringify(path)];
    if (extra && props.ch) result.x = extra;
    if (replace) result.r = true;
    if (json) result.j = true;
    return result;
  };

  if (beforeSensitive === true || afterSensitive === true) {
    const action = !hasBefore && !hasAfter ? "noop" : !hasBefore ? "create" : !hasAfter ? "delete" :
      unknown || beforeSensitive !== afterSensitive || !deepEqual(before, after) ? "update" : "noop";
    return node({
      a: action,
      b: hasBefore ? { t: "sens" } : undefined,
      f: hasAfter ? (unknown ? { t: "unk" } : { t: "sens" }) : undefined,
    });
  }

  if (unknown && !isComposite(after)) {
    if (!hasBefore) return node({ a: "create", f: { t: "unk" } });
    if (isComposite(before)) {
      const deleted = diffValue(key, before, undefined, { replacePaths, json, hiddenCounts }, path);
      return { ...deleted, a: "update", f: { t: "unk" } };
    }
    if (typeof before === "string" && before.includes("\n") && !json) {
      return { ...textNode(key, before, undefined, replace), a: "update", f: { t: "unk" } };
    }
    return node({ a: "update", b: leaf(before), f: { t: "unk" } });
  }

  if (!json && (typeof before === "string" || typeof after === "string") && !isComposite(before) && !isComposite(after)) {
    const parsedBefore = hasBefore ? parseJson(before) : undefined;
    const parsedAfter = present(after) ? parseJson(after) : undefined;
    if ((parsedBefore || !hasBefore) && (parsedAfter || !present(after)) && (parsedBefore || parsedAfter) &&
      Array.isArray(parsedBefore ?? parsedAfter) === Array.isArray(parsedAfter ?? parsedBefore)) {
      const inner = diffValue(null, parsedBefore, parsedAfter, { json: true, hiddenCounts }, path);
      return { ...inner, k: key, j: true, ...(replace ? { r: true } : {}) };
    }
    if ((hasBefore && before.includes("\n")) || (present(after) && after.includes("\n"))) {
      return textNode(key, before, after, replace);
    }
  }

  if (isComposite(before) || isComposite(after)) {
    if (hasBefore && present(after) &&
      (!isComposite(before) || !isComposite(after) || Array.isArray(before) !== Array.isArray(after))) {
      // The type changed, e.g. a single IAM policy Resource string became a list.
      if (isComposite(before) && isComposite(after)) {
        const removed = diffValue(key, before, undefined, { replacePaths, json }, path);
        return { ...removed, a: "update", f: leaf(JSON.stringify(after)) };
      }
      const options = { afterSensitive, afterUnknown, replacePaths, json };
      if (isComposite(after)) return { ...diffValue(key, undefined, after, options, path), a: "update", b: leaf(before) };
      return { ...diffValue(key, before, undefined, { replacePaths, json }, path), a: "update", f: leaf(after) };
    }
    const sample = isComposite(before) ? before : after;
    const child = (childKey, b, a, bIndex, aIndex) => diffValue(childKey, b, a, {
      beforeSensitive: beforeSensitive?.[bIndex],
      afterSensitive: afterSensitive?.[aIndex],
      afterUnknown: afterUnknown?.[aIndex],
      replacePaths,
      json,
      hiddenCounts,
    }, [...path, aIndex ?? bIndex]);

    if (Array.isArray(sample)) {
      const left = hasBefore ? before : [];
      const right = present(after) ? after : [];
      const ch = [];
      for (const op of lcs(left, right, deepEqual)) {
        if (op.same) {
          const [i, j] = op.same;
          ch.push(child(null, left[i], right[j], i, j));
          continue;
        }
        // Pair a removed and an added object that look alike, so that the change
        // is shown as an in-place update of the element instead of delete + create.
        const unpaired = [...op.removed];
        const pairs = new Map();
        for (const j of op.added) {
          const index = unpaired.findIndex((i) =>
            (op.removed.length === 1 && op.added.length === 1 && isObject(left[i]) && isObject(right[j])) ||
            similarity(left[i], right[j]) >= 0.5
          );
          if (index >= 0) pairs.set(j, unpaired.splice(index, 1)[0]);
        }
        for (const i of unpaired) ch.push(child(null, left[i], undefined, i, undefined));
        for (const j of op.added) {
          const i = pairs.get(j);
          ch.push(i === undefined ? child(null, undefined, right[j], undefined, j) : child(null, left[i], right[j], i, j));
        }
      }
      return node({ a: containerAction(hasBefore, hasAfter, ch), c: "array", ch });
    }

    const keys = [...new Set([
      ...Object.keys(hasBefore ? before : {}),
      ...Object.keys(present(after) ? after : {}),
      ...Object.keys(isObject(afterUnknown) ? afterUnknown : {}),
    ])];
    const ch = keys.map((childKey) => child(childKey, before?.[childKey], after?.[childKey], childKey, childKey));
    return node({ a: containerAction(hasBefore, hasAfter, ch), c: "object", ch });
  }

  const action = !hasBefore && !hasAfter ? "noop" : !hasBefore ? "create" : !hasAfter ? "delete" :
    before === after ? "noop" : "update";
  return node({
    a: action,
    b: hasBefore || action === "noop" ? leaf(before) : undefined,
    f: hasAfter || action === "noop" ? leaf(after) : undefined,
  });
}

export function changedLeafCount(node) {
  if (!node || node.a === "noop") return 0;
  // A value or block that is added or removed as a whole counts as one change.
  if (node.c === "text" || node.a === "create" || node.a === "delete") return 1;
  if (node.ch && !node.f?.t && !node.b?.t) return node.ch.reduce((sum, child) => sum + changedLeafCount(child), 0);
  if (node.ch) return Math.max(1, node.ch.reduce((sum, child) => sum + changedLeafCount(child), 0));
  return 1;
}

const forcesReplacement = (node) => node.r === true || (node.ch ?? []).some(forcesReplacement);

// Top-level attributes that change, for a one-line overview of an update.
export function changedKeys(node) {
  if (!node || node.a !== "update" || node.c !== "object") return [];
  return node.ch.filter((child) => child.a !== "noop")
    .map((child) => ({ key: String(child.k), replace: forcesReplacement(child) }))
    .sort((x, y) => Number(y.replace) - Number(x.replace) || x.key.localeCompare(y.key));
}
