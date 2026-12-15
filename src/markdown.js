// Renders a plan as GitHub-flavored Markdown for pull request comments.
// Each resource is a <details> element holding either
// - a ```diff block (style "diff"): GitHub colors lines starting with "+"
//   (green), "-" (red) and "!" (orange), or
// - an HTML table of changed values (style "html"), using only elements
//   that GitHub keeps when it sanitizes Markdown.
import { preparePlan } from "./plan.js";
import { lineText, outputLines, resourceLines } from "./lines.js";
import { changeRows } from "./rows.js";
import { hasChanges, isDestructive, labels, planSummary, textNote } from "./index.js";

// Only text content is escaped: the output never puts values into attributes.
const escapeHtml = (text) => text.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[char]);
const diffMarks = { "+": "+", "-": "-", "~": "!", "-/+": "!", "+/-": "!" };

function diffBlock(lines) {
  const body = lines.map((line) => `${diffMarks[line.m] ?? " "}${lineText(line)}`.trimEnd()).join("\n");
  let fence = "```";
  while (body.includes(fence)) fence += "`";
  return `${fence}diff\n${body}\n${fence}`;
}

function details(summary, body, open = false) {
  return `<details${open ? " open" : ""}><summary>${summary}</summary>\n\n${body}\n\n</details>`;
}

const icons = { create: "🟢", delete: "🔴", update: "🟡", noop: "⚪" };
const plural = (count, noun) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function value(segments) {
  if (!segments) return "";
  if (segments.length === 1 && ["unk", "sens"].includes(segments[0][0])) return `<i>${escapeHtml(segments[0][1])}</i>`;
  const text = segments.map(([cls, part]) => (cls.endsWith("-hl") ? `<b>${escapeHtml(part)}</b>` : escapeHtml(part))).join("");
  return `<code>${text}</code>`;
}

function changeTable({ rows, hidden }, { single = null, hiddenLabel = "unchanged" } = {}) {
  const head = single ? `<th></th><th>Attribute</th><th>${single === "before" ? "Value" : "Value"}</th>` :
    "<th></th><th>Attribute</th><th>Before</th><th>After</th>";
  const body = rows.map((row) => {
    const name = `<code>${escapeHtml(row.path)}</code>${row.replace ? "<br><b>⚠️ forces replacement</b>" : ""}`;
    let cells;
    if (row.lines) {
      const lines = row.lines.map((line) => `${line.action === "create" ? "+" : "-"} ${escapeHtml(line.text)}`).join("\n");
      cells = `<td colspan="${single ? 1 : 2}"><pre>${lines}</pre></td>`;
    } else if (row.action === "noop" && !single) {
      cells = `<td colspan="2">${value(row.after ?? row.before)}</td>`;
    } else if (single) {
      cells = `<td>${value(row[single])}</td>`;
    } else {
      cells = `<td>${value(row.before)}</td><td>${value(row.after)}</td>`;
    }
    return `<tr><td>${icons[row.action]}</td><td>${name}</td>${cells}</tr>`;
  }).join("\n");
  const table = rows.length ? `<table>\n<thead><tr>${head}</tr></thead>\n<tbody>\n${body}\n</tbody>\n</table>` : "";
  const note = hidden ? `<sub>${plural(hidden, `${hiddenLabel} attribute`)} hidden</sub>` : "";
  return [table, note].filter(Boolean).join("\n\n") || "<sub>No attributes.</sub>";
}

function resourceTable(entry, options) {
  const notes = entry.notes.map((note) => `<p>ℹ️ ${escapeHtml(note)}</p>`).join("\n");
  const rows = changeRows(entry.diff, options);
  const destroyed = entry.diff?.a === "delete";
  const created = entry.diff?.a === "create";
  const table = changeTable(rows, {
    single: destroyed ? "before" : created ? "after" : null,
    hiddenLabel: destroyed && !options.showUnchanged ? "other" : "unchanged",
  });
  return [notes, table].filter(Boolean).join("\n\n");
}

function summaryOf(entry) {
  const subject = entry.action === "move" ? entry.previousAddress : entry.address;
  const changed = entry.changed > 0 && (entry.action === "update" || entry.action === "replace") ?
    ` <sub>(${plural(entry.changed, "change")})</sub>` : "";
  return `<code>${escapeHtml(entry.marker.trim() || "·")}</code> <code>${escapeHtml(subject)}</code> ${escapeHtml(entry.sentence)}${changed}`;
}

export function renderMarkdown(plan, { showUnchanged = false, style = "diff" } = {}) {
  const data = preparePlan(plan);
  const html = style === "html";
  const options = { showUnchanged };
  const parts = ["## Terraform plan"];
  if (data.meta.fromText) parts.push(`> [!NOTE]\n> ${textNote}`);
  if (data.meta.errored) parts.push("> [!CAUTION]\n> Planning failed. This plan is incomplete and must not be applied.");
  if (!hasChanges(data)) {
    parts.push("No changes. Your infrastructure matches the configuration.");
    return `${parts.join("\n\n")}\n`;
  }
  parts.push(`**${planSummary(data.counts)}**`);
  const counts = Object.entries(labels).filter(([kind]) => data.counts[kind] > 0);
  parts.push(`| ${counts.map(([, label]) => label).join(" | ")} |\n|${counts.map(() => ":-:").join("|")}|\n| ${counts.map(([kind]) => data.counts[kind]).join(" | ")} |`);

  const destructive = data.resources.filter(isDestructive);
  if (destructive.length) {
    parts.push([
      "> [!WARNING]",
      `> **${plural(destructive.length, "resource")} will be destroyed or replaced**`,
      ">",
      ...destructive.map((entry) => `> - \`${entry.marker}\` \`${entry.address}\` ${entry.sentence}`),
    ].join("\n"));
  }

  const body = (entry) => (html ? resourceTable(entry, options) : diffBlock(resourceLines(entry, options)));
  if (data.resources.length) {
    parts.push("### Resource changes");
    for (const entry of data.resources) parts.push(details(summaryOf(entry), body(entry)));
  }
  if (data.outputs.length) {
    parts.push("### Changes to outputs");
    parts.push(html ?
      changeTable(changeRows({ a: "update", c: "object", ch: data.outputs.map((output) => ({ ...output.diff, k: output.name })) }, options)) :
      diffBlock(outputLines(data.outputs, options)));
  }
  if (data.drift.length) {
    const drift = data.drift.map((entry) => (html ?
      `<p><code>${escapeHtml(entry.address)}</code> ${escapeHtml(entry.sentence)}</p>\n\n${resourceTable(entry, options)}` :
      diffBlock(resourceLines(entry, options)))).join("\n\n");
    parts.push(details(`Objects changed outside of Terraform (${data.drift.length})`,
      `Terraform detected these changes while refreshing state. They are not actions of this plan.\n\n${drift}`));
  }
  return `${parts.join("\n\n")}\n`;
}

// The same Markdown with HTML tables instead of diff code blocks.
export function renderMarkdownHtml(plan, options = {}) {
  return renderMarkdown(plan, { ...options, style: "html" });
}
