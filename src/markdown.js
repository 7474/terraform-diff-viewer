// Renders a plan as GitHub-flavored Markdown for pull request comments.
// Each resource is a <details> element holding a ```diff block: GitHub colors
// lines starting with "+" (green), "-" (red) and "!" (orange).
import { preparePlan } from "./plan.js";
import { lineText, outputLines, resourceLines } from "./lines.js";
import { hasChanges, isDestructive, labels, planSummary, textNote } from "./index.js";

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

export function renderMarkdown(plan, { showUnchanged = false } = {}) {
  const data = preparePlan(plan);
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
