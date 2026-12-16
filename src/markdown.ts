// Renders a plan as GitHub-flavored Markdown for pull request comments.
// Each resource is a <details> element holding either
// - a ```diff block (style "diff"): GitHub colors lines starting with "+"
//   (green), "-" (red) and "!" (orange), or
// - an HTML table of changed values (style "html"), using only elements
//   that GitHub keeps when it sanitizes Markdown.
import { prepare } from "./plan.ts";
import { lineText, outputLines, resourceLines } from "./lines.ts";
import { changeRows } from "./rows.ts";
import {
  applyHeadline, attentionOf, hasChanges, isDestructive, labels, noAttributesNote, noPlanNote, outputValueText,
  planSummary, statusLabels, textNote,
} from "./index.ts";
import type { Rows } from "./rows.ts";
import type {
  Action, Diagnostic, DiffNode, Line, LineOptions, Operation, OutputEntry, Plan, PrepareOptions, PreparedData,
  ResourceEntry, ResultStatus, Segment,
} from "./types.ts";

export interface MarkdownOptions extends LineOptions, PrepareOptions {
  // "diff": ```diff blocks; "html": HTML tables of changed values.
  style?: "diff" | "html";
}

// Only text content is escaped: the output never puts values into attributes.
const escapeHtml = (text: string) => text.replace(/[&<>]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" } as Record<string, string>)[char]!);
const diffMarks: Record<string, string> = { "+": "+", "-": "-", "~": "!", "-/+": "!", "+/-": "!" };

function diffBlock(lines: Line[]): string {
  const body = lines.map((line) => `${diffMarks[line.m] ?? " "}${lineText(line)}`.trimEnd()).join("\n");
  let fence = "```";
  while (body.includes(fence)) fence += "`";
  return `${fence}diff\n${body}\n${fence}`;
}

function details(summary: string, body: string, open = false): string {
  return `<details${open ? " open" : ""}><summary>${summary}</summary>\n\n${body}\n\n</details>`;
}

const icons: Record<Action, string> = { create: "🟢", delete: "🔴", update: "🟡", noop: "⚪" };
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

function value(segments: Segment[] | undefined): string {
  if (!segments) return "";
  const [first] = segments;
  if (segments.length === 1 && first && ["unk", "sens"].includes(first[0])) return `<i>${escapeHtml(first[1])}</i>`;
  const text = segments.map(([cls, part]) => (cls.endsWith("-hl") ? `<b>${escapeHtml(part)}</b>` : escapeHtml(part))).join("");
  return `<code>${text}</code>`;
}

function changeTable({ rows, hidden }: Rows,
  { single = null, hiddenLabel = "unchanged" }: { single?: "before" | "after" | null; hiddenLabel?: string } = {}): string {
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

function resourceTable(entry: ResourceEntry, options: LineOptions): string {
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

function summaryOf(entry: ResourceEntry): string {
  const subject = entry.action === "move" ? entry.previousAddress ?? entry.address : entry.address;
  const changed = entry.changed > 0 && (entry.action === "update" || entry.action === "replace") ?
    ` <sub>(${plural(entry.changed, "change")})</sub>` : "";
  return `<code>${escapeHtml(entry.marker.trim() || "·")}</code> <code>${escapeHtml(subject)}</code> ${escapeHtml(entry.sentence)}${changed}`;
}


function textBlock(text: string, language = "text"): string {
  let fence = "```";
  while (text.includes(fence)) fence += "`";
  return `${fence}${language}\n${text}\n${fence}`;
}

const statusEmoji: Record<ResultStatus, string> = { complete: "✅", errored: "❌", started: "⏳", pending: "⏸️", unknown: "❔" };
const headlineCallout: Record<string, string> = { succeeded: "TIP", failed: "CAUTION", incomplete: "WARNING" };

function diagnosticMarkdown(diagnostic: Diagnostic): string {
  const where = [diagnostic.address && `with ${diagnostic.address}`, diagnostic.location && `on ${diagnostic.location}`,
    diagnostic.context && `in ${diagnostic.context}`].filter(Boolean).join(", ");
  const body = [where, diagnostic.code, diagnostic.detail].filter(Boolean).join("\n\n");
  const title = `**${diagnostic.severity === "warning" ? "Warning" : "Error"}: ${escapeHtml(diagnostic.summary)}**`;
  return body ? `${title}\n\n${textBlock(body)}` : title;
}

// The outputs of a plan as one object, for the table of changed values.
const outputsNode = (outputs: OutputEntry[]): DiffNode =>
  ({ k: null, a: "update", c: "object", ch: outputs.map((output) => ({ ...output.diff, k: output.name })) });

function renderApplyMarkdown(data: PreparedData, { showUnchanged, html }: { showUnchanged: boolean; html: boolean }): string {
  const options = { showUnchanged };
  const apply = data.apply!;
  const parts = ["## Terraform apply"];
  const attention = attentionOf(data);
  parts.push([
    `> [!${headlineCallout[apply.status]}]`,
    `> **${applyHeadline(apply)}**`,
    ...(attention.length ? [">", ...attention.map((entry) =>
      `> - ${statusEmoji[entry.result!.status]} \`${entry.address}\` ${entry.result!.text}`)] : []),
  ].join("\n"));
  const notes = [
    data.meta.fromText && textNote,
    apply.planSource === "progress" && noPlanNote,
    !apply.attributes && data.resources.length > 0 && noAttributesNote,
  ].filter(Boolean);
  if (notes.length) parts.push(`> [!NOTE]\n${notes.map((note) => `> ${note}`).join("\n>\n")}`);
  if (apply.planSource !== "progress" && hasChanges(data)) parts.push(planSummary(data.counts));
  const statuses = (Object.entries(statusLabels) as [ResultStatus, string][]).filter(([status]) => apply.statuses[status] > 0);
  if (statuses.length) {
    parts.push(`| ${statuses.map(([status, label]) => `${statusEmoji[status]} ${label}`).join(" | ")} |\n|${statuses.map(() => ":-:").join("|")}|\n| ${statuses.map(([status]) => apply.statuses[status]).join(" | ")} |`);
  }
  for (const diagnostic of apply.diagnostics) parts.push(diagnosticMarkdown(diagnostic));

  if (data.resources.length) {
    parts.push("### Resources");
    // Without attributes, errors or output, a resource is one line of a list.
    let list: string[] = [];
    const flush = () => {
      if (list.length) parts.push(list.join("\n"));
      list = [];
    };
    for (const entry of data.resources) {
      const result = entry.result!;
      const summary = `${statusEmoji[result.status]} <code>${escapeHtml(entry.marker.trim() || "·")}</code> <code>${escapeHtml(entry.address)}</code> ${escapeHtml(result.text)}` +
        (result.id ? ` <sub>id=${escapeHtml(result.id)}</sub>` : "");
      if (entry.diff === null && !result.diagnostics.length && !result.provisioners.some((provisioner) => provisioner.output.length)) {
        list.push(`- ${summary}`);
        continue;
      }
      flush();
      const body = [
        ...result.diagnostics.map(diagnosticMarkdown),
        ...result.provisioners.filter((provisioner) => provisioner.output.length).map((provisioner) =>
          `Provisioner \`${provisioner.name}\` output:\n\n${textBlock(provisioner.output.join("\n"))}`),
        entry.diff === null ? `Planned: ${entry.action === "move" ? `moved from \`${entry.previousAddress}\`` : entry.sentence}. Attribute values are not in the apply log.` :
          html ? resourceTable(entry, options) : diffBlock(resourceLines(entry, options)),
      ];
      parts.push(details(summary, body.join("\n\n"), ["errored", "started"].includes(result.status)));
    }
    flush();
  }
  if (apply.outputs?.length) {
    parts.push("### Outputs");
    parts.push(textBlock(apply.outputs.map((output) => `${output.name} = ${outputValueText(output)}`).join("\n"), "hcl"));
  } else if (data.outputs.length) {
    parts.push("### Planned changes to outputs");
    parts.push(html ?
      changeTable(changeRows(outputsNode(data.outputs), options)) :
      diffBlock(outputLines(data.outputs, options)));
  }
  return `${parts.join("\n\n")}\n`;
}


// `input` is a plan or an apply log; `options.plan` is the plan of an apply log.
export function renderMarkdown(input: string | Plan, { showUnchanged = false, style = "diff", plan }: MarkdownOptions = {}): string {
  const data = prepare(input, { plan });
  const html = style === "html";
  const options = { showUnchanged };
  if (data.apply) return renderApplyMarkdown(data, { showUnchanged, html });
  const parts = ["## Terraform plan"];
  if (data.meta.fromText) parts.push(`> [!NOTE]\n> ${textNote}`);
  if (data.meta.errored) parts.push("> [!CAUTION]\n> Planning failed. This plan is incomplete and must not be applied.");
  if (!hasChanges(data)) {
    parts.push("No changes. Your infrastructure matches the configuration.");
    return `${parts.join("\n\n")}\n`;
  }
  parts.push(`**${planSummary(data.counts)}**`);
  const counts = (Object.entries(labels) as [Operation, string][]).filter(([kind]) => data.counts[kind] > 0);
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

  const body = (entry: ResourceEntry) => (html ? resourceTable(entry, options) : diffBlock(resourceLines(entry, options)));
  if (data.resources.length) {
    parts.push("### Resource changes");
    for (const entry of data.resources) parts.push(details(summaryOf(entry), body(entry)));
  }
  if (data.outputs.length) {
    parts.push("### Changes to outputs");
    parts.push(html ?
      changeTable(changeRows(outputsNode(data.outputs), options)) :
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
export function renderMarkdownHtml(plan: string | Plan, options: Omit<MarkdownOptions, "style"> = {}): string {
  return renderMarkdown(plan, { ...options, style: "html" });
}
