// Renders a plan as GitHub-flavored Markdown for pull request comments.
// Each resource is a <details> element holding a ```diff block: GitHub colors
// lines starting with "+" (green), "-" (red) and "!" (orange).
import { prepare } from "./plan.js";
import { lineText, outputLines, resourceLines } from "./lines.js";
import {
  applyHeadline, attentionOf, hasChanges, isDestructive, labels, noAttributesNote, noPlanNote, outputValueText,
  planSummary, statusLabels, textNote,
} from "./index.js";

const escapeHtml = (text) => text.replace(/[&<>"]/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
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

function textBlock(text, language = "text") {
  let fence = "```";
  while (text.includes(fence)) fence += "`";
  return `${fence}${language}\n${text}\n${fence}`;
}

const statusEmoji = { complete: "✅", errored: "❌", started: "⏳", pending: "⏸️", unknown: "❔" };
const headlineCallout = { succeeded: "TIP", failed: "CAUTION", incomplete: "WARNING" };

function diagnosticMarkdown(diagnostic) {
  const where = [diagnostic.address && `with ${diagnostic.address}`, diagnostic.location && `on ${diagnostic.location}`,
    diagnostic.context && `in ${diagnostic.context}`].filter(Boolean).join(", ");
  const body = [where, diagnostic.code, diagnostic.detail].filter(Boolean).join("\n\n");
  const title = `**${diagnostic.severity === "warning" ? "Warning" : "Error"}: ${escapeHtml(diagnostic.summary)}**`;
  return body ? `${title}\n\n${textBlock(body)}` : title;
}

function renderApplyMarkdown(data, { showUnchanged }) {
  const apply = data.apply;
  const parts = ["## Terraform apply"];
  const attention = attentionOf(data);
  parts.push([
    `> [!${headlineCallout[apply.status]}]`,
    `> **${applyHeadline(apply)}**`,
    ...(attention.length ? [">", ...attention.map((entry) =>
      `> - ${statusEmoji[entry.result.status]} \`${entry.address}\` ${entry.result.text}`)] : []),
  ].join("\n"));
  const notes = [
    data.meta.fromText && textNote,
    apply.planSource === "progress" && noPlanNote,
    !apply.attributes && data.resources.length > 0 && noAttributesNote,
  ].filter(Boolean);
  if (notes.length) parts.push(`> [!NOTE]\n${notes.map((note) => `> ${note}`).join("\n>\n")}`);
  if (apply.planSource !== "progress" && hasChanges(data)) parts.push(planSummary(data.counts));
  const statuses = Object.entries(statusLabels).filter(([status]) => apply.statuses[status] > 0);
  if (statuses.length) {
    parts.push(`| ${statuses.map(([status, label]) => `${statusEmoji[status]} ${label}`).join(" | ")} |\n|${statuses.map(() => ":-:").join("|")}|\n| ${statuses.map(([status]) => apply.statuses[status]).join(" | ")} |`);
  }
  for (const diagnostic of apply.diagnostics) parts.push(diagnosticMarkdown(diagnostic));

  if (data.resources.length) {
    parts.push("### Resources");
    // Without attributes, errors or output, a resource is one line of a list.
    let list = [];
    const flush = () => {
      if (list.length) parts.push(list.join("\n"));
      list = [];
    };
    for (const entry of data.resources) {
      const result = entry.result;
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
          diffBlock(resourceLines(entry, { showUnchanged })),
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
    parts.push(diffBlock(outputLines(data.outputs, { showUnchanged })));
  }
  return `${parts.join("\n\n")}\n`;
}

// `input` is a plan or an apply log; `options.plan` is the plan of an apply log.
export function renderMarkdown(input, { showUnchanged = false, plan } = {}) {
  const data = prepare(input, { plan });
  if (data.apply) return renderApplyMarkdown(data, { showUnchanged });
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
      `> **${destructive.length} resource${destructive.length === 1 ? "" : "s"} will be destroyed or replaced**`,
      ">",
      ...destructive.map((entry) => `> - \`${entry.marker}\` \`${entry.address}\` ${entry.sentence}`),
    ].join("\n"));
  }

  if (data.resources.length) {
    parts.push("### Resource changes");
    for (const entry of data.resources) {
      const [subject, rest] = entry.action === "move" ? [entry.previousAddress, entry.sentence] : [entry.address, entry.sentence];
      const summary = `<code>${escapeHtml(entry.marker.trim() || "·")}</code> <code>${escapeHtml(subject)}</code> ${escapeHtml(rest)}` +
        (entry.changed > 0 && (entry.action === "update" || entry.action === "replace") ? ` <sub>(${entry.changed} change${entry.changed === 1 ? "" : "s"})</sub>` : "");
      parts.push(details(summary, diffBlock(resourceLines(entry, { showUnchanged }))));
    }
  }
  if (data.outputs.length) {
    parts.push("### Changes to outputs");
    parts.push(diffBlock(outputLines(data.outputs, { showUnchanged })));
  }
  if (data.drift.length) {
    const body = data.drift.map((entry) => diffBlock(resourceLines(entry, { showUnchanged }))).join("\n\n");
    parts.push(details(`Objects changed outside of Terraform (${data.drift.length})`,
      `Terraform detected these changes while refreshing state. They are not actions of this plan.\n\n${body}`));
  }
  return `${parts.join("\n\n")}\n`;
}
