import React, { useState } from "react";
import { prepare, prepareApply } from "./plan.ts";
import { outputLines, resourceBodyLines } from "./lines.ts";
import { viewerCss } from "./styles.ts";
import type {
  ApplyInfo, ApplyOutput, ChangedKey, Diagnostic as DiagnosticData, Line, Operation, Plan, PreparedData, ResourceEntry,
  ResourceResult, ResultStatus, ViewerTheme,
} from "./types.ts";

export type * from "./types.ts";

const h = React.createElement;

export const labels: Record<Operation, string> = {
  create: "Create",
  update: "Update",
  delete: "Destroy",
  replace: "Replace",
  import: "Import",
  move: "Move",
  forget: "Forget",
  read: "Read",
};

const kindTitles: Record<Operation, string> = {
  create: "Resources to be created (including replacements)",
  update: "Resources to be updated in-place",
  delete: "Resources to be destroyed (including replacements)",
  replace: "Resources to be destroyed and re-created",
  import: "Existing objects to be imported",
  move: "Resources whose address changes (moved blocks)",
  forget: "Resources removed from state without being destroyed",
  read: "Data sources read during apply",
};

export const textNote = "Converted from the text output of terraform plan: attributes that Terraform hid as unchanged are not included, and values are shown as Terraform printed them.";

export const statusLabels: Record<ResultStatus, string> = {
  complete: "Applied",
  errored: "Failed",
  started: "Not finished",
  pending: "Not applied",
  unknown: "Unknown",
};

const statusTitles: Record<ResultStatus, string> = {
  complete: "Resources whose apply step completed",
  errored: "Resources whose apply step failed",
  started: "Resources whose apply step started but did not report a result",
  pending: "Planned changes that Terraform did not start",
  unknown: "State-only changes (moves, imports, forgets) of an apply that did not finish",
};

export const statusMarks: Record<ResultStatus, string> = { complete: "✓", errored: "✗", started: "…", pending: "○", unknown: "?" };

export const noAttributesNote = "The apply log names each planned action but not the attribute values. Pass the applied plan (terraform show -json) to see them.";

export const noPlanNote = "The log does not include the plan, so changes that Terraform never started are not listed.";

export function applyHeadline(apply: ApplyInfo): string {
  const { statuses } = apply;
  if (apply.status === "succeeded") return apply.summary!.text;
  if (apply.status === "failed") {
    const parts: string[] = [];
    if (statuses.errored) parts.push(`${statuses.errored} resource${statuses.errored === 1 ? "" : "s"} failed`);
    if (statuses.started) parts.push(`${statuses.started} did not finish`);
    if (statuses.pending) parts.push(`${statuses.pending} not applied`);
    return `Apply failed${parts.length ? `: ${parts.join(", ")}` : ""}.`;
  }
  return "The log ends before Terraform reported the result of the apply.";
}

export function outputValueText(output: ApplyOutput): string {
  if (output.sensitive) return "(sensitive value)";
  if (output.text != null) return output.text;
  if (!output.known) return "(known after apply)";
  return JSON.stringify(output.value, null, 2);
}

const attentionOrder: (ResultStatus | undefined)[] = ["errored", "started", "pending"];

// Resources of an apply that did not get applied, failures first.
export function attentionOf(data: PreparedData): ResourceEntry[] {
  return data.resources.filter((entry) => attentionOrder.includes(entry.result?.status))
    .sort((a, b) => attentionOrder.indexOf(a.result!.status) - attentionOrder.indexOf(b.result!.status));
}

export function planSummary(counts: Record<Operation, number>): string {
  const parts: string[] = [];
  if (counts.import) parts.push(`${counts.import} to import`);
  parts.push(`${counts.create} to add`, `${counts.update} to change`, `${counts.delete} to destroy`);
  if (counts.forget) parts.push(`${counts.forget} to forget`);
  return `Plan: ${parts.join(", ")}.`;
}

export function hasChanges(data: PreparedData): boolean {
  return data.resources.length > 0 || data.outputs.length > 0;
}

export function isDestructive(entry: ResourceEntry): boolean {
  return entry.action === "delete" || entry.action === "replace";
}

function Lines({ lines }: { lines: Line[] }) {
  return h("div", { className: "tfdv-code" }, lines.map((line, index) =>
    h("div", { key: index, className: `tfdv-line tfdv-l-${line.a}` },
      h("span", { className: "tfdv-gutter" },
        "    ".repeat(line.d),
        h("span", { className: `tfdv-m-${line.a}` }, line.m.padStart(3)),
        " "),
      h("span", { className: "tfdv-content" }, line.s.map(([cls, text], part) =>
        h("span", { key: part, className: `tfdv-s-${cls}` }, text)
      ))
    )
  ));
}

function Address({ address }: { address: string }) {
  const match = /^((?:module\.[^.[]+(?:\[[^\]]*\])?\.)*)(.*)$/.exec(address)!;
  return h("code", { className: "tfdv-addr" },
    match[1] ? h("span", { className: "tfdv-mod" }, match[1]) : null,
    match[2]);
}

function Diagnostic({ diagnostic }: { diagnostic: DiagnosticData }) {
  return h("div", { className: `tfdv-diag tfdv-diag-${diagnostic.severity}` },
    h("strong", null, `${diagnostic.severity === "warning" ? "Warning" : "Error"}: ${diagnostic.summary}`),
    (diagnostic.address || diagnostic.location) && h("p", { className: "tfdv-diag-where" },
      [diagnostic.address && `with ${diagnostic.address}`, diagnostic.location && `on ${diagnostic.location}`,
        diagnostic.context && `in ${diagnostic.context}`].filter(Boolean).join(", ")),
    diagnostic.code && h("pre", { className: "tfdv-pre" }, diagnostic.code),
    diagnostic.detail && h("pre", { className: "tfdv-pre tfdv-diag-detail" }, diagnostic.detail));
}

function ApplyResult({ result }: { result: ResourceResult }) {
  return h(React.Fragment, null,
    result.diagnostics.map((diagnostic, index) => h(Diagnostic, { key: `d${index}`, diagnostic })),
    result.provisioners.map((provisioner, index) => h("div", { key: `p${index}`, className: "tfdv-prov" },
      h("p", null, `Provisioner ${provisioner.name}: ${provisioner.status === "errored" ? "failed" : provisioner.status === "complete" ? "complete" : "running"}`),
      provisioner.output.length > 0 && h("pre", { className: "tfdv-pre" }, provisioner.output.join("\n")))));
}

const visibleKeys = 6;

// Changed top-level attributes, so that a collapsed card still says what changes.
function KeyList({ keys }: { keys: ChangedKey[] }) {
  const shown = keys.slice(0, visibleKeys);
  return h("span", { className: "tfdv-keys" },
    shown.map(({ key, replace }) => h("code", {
      key, className: replace ? "tfdv-key-rep" : undefined, title: replace ? "Forces replacement" : undefined,
    }, key)),
    keys.length > shown.length && h("span", null, `+${keys.length - shown.length}`));
}

function ResourceCard({ entry, showUnchanged, open, drift = false }:
  { entry: ResourceEntry; showUnchanged: boolean; open: boolean; drift?: boolean }) {
  const badges: [string, string][] = [];
  const result = entry.result;
  if (result) badges.push([`st-${result.status}`, `${statusMarks[result.status]} ${statusLabels[result.status]}`]);
  if (drift) {
    badges.push([entry.action, entry.action === "delete" ? "Deleted outside Terraform" : "Changed outside Terraform"]);
  } else {
    badges.push([entry.action, entry.action === "noop" ? "No changes" : `${entry.marker.trim() || "·"} ${labels[entry.action as Operation]}`]);
    if (entry.action !== "import" && entry.kinds.includes("import")) badges.push(["import", labels.import]);
    if (entry.action !== "move" && entry.kinds.includes("move")) badges.push(["move", labels.move]);
  }
  const lines = resourceBodyLines(entry.diff, { showUnchanged });
  const sentence = result ? result.text : entry.action === "move" ? `moved from ${entry.previousAddress}` : entry.sentence;
  const notes = result ? [entry.action === "move" ? `moved from ${entry.previousAddress}` : `planned: ${entry.sentence}`, ...entry.notes] : entry.notes;
  return h("details", { className: `tfdv-res tfdv-res-${entry.action}`, id: `tfdv-${entry.id}`, open },
    h("summary", null,
      badges.map(([kind, text]) => h("span", { key: kind, className: `tfdv-badge tfdv-c-${kind}` }, text)),
      h(Address, { address: entry.address }),
      h("span", { className: "tfdv-sentence" }, sentence),
      result?.id && h("code", { className: "tfdv-id" }, `id=${result.id}`),
      entry.changedKeys.length > 0 && h(KeyList, { keys: entry.changedKeys }),
      entry.changed > 0 && (drift || entry.action === "update" || entry.action === "replace") && h("span", { className: "tfdv-stat" },
        `${entry.changed} change${entry.changed === 1 ? "" : "s"}`)
    ),
    notes.length > 0 && h("ul", { className: "tfdv-notes" },
      notes.map((note, index) => h("li", { key: index }, note))),
    result && h(ApplyResult, { result }),
    lines.length > 0 ? h(Lines, { lines }) : h("p", { className: "tfdv-notes" },
      entry.diff === null ? "Attribute values are not in the apply log." : "No attributes.")
  );
}

// [class name, group, label, count, title] of a filter chip.
type Chip = [string, string, string, number, string];

function matches(entry: ResourceEntry, query: string): boolean {
  if (!query) return true;
  const needle = query.toLowerCase();
  return [entry.address, entry.previousAddress ?? ""].some((text) => text.toLowerCase().includes(needle));
}

export interface ViewerContentProps {
  data: PreparedData;
  interactive?: boolean;
  theme?: ViewerTheme;
}

export function ViewerContent({ data, interactive = false, theme: initialTheme = "system" }: ViewerContentProps) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [expansion, setExpansion] = useState<{ epoch: number; open: boolean | null }>({ epoch: 0, open: null });
  const [theme, setTheme] = useState<ViewerTheme>(initialTheme);

  const apply = data.apply;
  const groupsOf = (entry: ResourceEntry): string[] => apply ? [entry.result!.status] : entry.kinds;
  const resources = data.resources.filter((entry) =>
    matches(entry, query) && (selected.length === 0 || selected.some((group) => groupsOf(entry).includes(group)))
  );
  const attention = apply ? attentionOf(data) : [];
  const applyOutputs = apply?.outputs ?? [];
  const destructive = data.resources.filter(isDestructive);
  const toggle = (kind: string) => setSelected((current) =>
    current.includes(kind) ? current.filter((item) => item !== kind) : [...current, kind]);
  const openFor = (entry: ResourceEntry) => expansion.open ?? (apply ? ["errored", "started"].includes(entry.result?.status ?? "") : false);
  const cardKey = (entry: ResourceEntry) => `${entry.id}-${expansion.epoch}`;
  const meta = [
    data.meta.terraformVersion && `Terraform ${data.meta.terraformVersion}`,
    apply ? `from terraform apply ${apply.source === "json" ? "-json" : "text"} output` :
      data.meta.fromText ? "from terraform plan text output" :
        data.meta.formatVersion && `JSON format ${data.meta.formatVersion}`,
    `${data.resources.length} resource${data.resources.length === 1 ? "" : "s"} ${apply ? "in the apply" : "with changes"}`,
  ].filter(Boolean).join(" · ");

  return h("section", { className: "tfdv", "data-theme": theme === "system" ? undefined : theme },
    h("style", { dangerouslySetInnerHTML: { __html: viewerCss } }),
    h("h2", null, apply ? "Terraform apply" : "Terraform plan"),
    h("p", { className: "tfdv-meta" }, meta),
    apply && h("p", { className: `tfdv-status tfdv-status-${apply.status}`, role: apply.status === "succeeded" ? undefined : "alert" },
      applyHeadline(apply)),
    data.meta.fromText && h("p", { className: "tfdv-text-note" }, textNote),
    apply && apply.planSource === "progress" && h("p", { className: "tfdv-text-note" }, noPlanNote),
    apply && !apply.attributes && data.resources.length > 0 && h("p", { className: "tfdv-text-note" }, noAttributesNote),
    data.meta.errored && h("p", { className: "tfdv-error", role: "alert" },
      "Planning failed. This plan is incomplete and must not be applied."),
    apply?.planSource !== "progress" && h("p", { className: "tfdv-summary" },
      hasChanges(data) ? h(apply ? "span" : "strong", null, planSummary(data.counts)) :
        "No changes. Your infrastructure matches the configuration."),
    h("ul", { className: "tfdv-chips" }, (apply ?
      (Object.entries(statusLabels) as [ResultStatus, string][]).filter(([status]) => apply.statuses[status] > 0 || ["complete", "errored"].includes(status))
        .map(([status, label]): Chip => [`st-${status}`, status, `${statusMarks[status]} ${label}`, apply.statuses[status], statusTitles[status]]) :
      (Object.entries(labels) as [Operation, string][]).map(([kind, label]): Chip => [kind, kind, label, data.counts[kind], kindTitles[kind]])
    ).map(([cls, group, label, count, title]) => {
      const content = [h("span", { key: "l" }, label), h("b", { key: "c" }, count)];
      const props = { className: `tfdv-chip tfdv-c-${cls}`, title };
      return h("li", { key: group }, interactive ?
        h("button", {
          ...props, type: "button", "aria-pressed": selected.includes(group),
          disabled: count === 0, onClick: () => toggle(group),
        }, content) :
        h("span", props, content));
    })),
    apply && apply.diagnostics.map((diagnostic, index) => h(Diagnostic, { key: `g${index}`, diagnostic })),
    attention.length > 0 && h("div", { className: "tfdv-alert", role: "note" },
      h("strong", null, `${attention.length} resource${attention.length === 1 ? "" : "s"} did not apply`),
      h("ul", null, attention.map((entry) => h("li", { key: entry.id },
        h("a", { href: `#tfdv-${entry.id}` }, h("code", null, `${statusMarks[entry.result!.status]} ${entry.address}`)),
        ` ${entry.result!.text}`)))),
    !apply && destructive.length > 0 && h("div", { className: "tfdv-alert", role: "note" },
      h("strong", null, `${destructive.length} resource${destructive.length === 1 ? "" : "s"} will be destroyed or replaced`),
      h("ul", null, destructive.map((entry) => h("li", { key: entry.id },
        h("a", { href: `#tfdv-${entry.id}`, onClick: () => { (document.getElementById(`tfdv-${entry.id}`) as HTMLDetailsElement).open = true; } }, h("code", null, `${entry.marker} ${entry.address}`)),
        ` ${entry.sentence}`)))),
    interactive && h("div", { className: "tfdv-toolbar" },
      h("input", {
        type: "search", value: query, placeholder: "Filter by address", "aria-label": "Filter by address",
        onChange: (event) => setQuery(event.target.value),
      }),
      h("label", null, h("input", {
        type: "checkbox", checked: showUnchanged, onChange: (event) => setShowUnchanged(event.target.checked),
      }), "Show all attributes"),
      h("label", null, "Theme", h("select", {
        value: theme, onChange: (event) => {
          const value = (event.target as HTMLSelectElement).value;
          if (value === "system" || value === "light" || value === "dark") setTheme(value);
        },
        "aria-label": "Theme",
      },
      h("option", { value: "system" }, "System"),
      h("option", { value: "light" }, "Light"),
      h("option", { value: "dark" }, "Dark"))),
      h("button", { type: "button", onClick: () => setExpansion((e) => ({ epoch: e.epoch + 1, open: true })) }, "Expand all"),
      h("button", { type: "button", onClick: () => setExpansion((e) => ({ epoch: e.epoch + 1, open: false })) }, "Collapse all"),
      (selected.length > 0 || query) && h("button", {
        type: "button", onClick: () => { setSelected([]); setQuery(""); },
      }, "Clear filters"),
      h("span", { className: "tfdv-count", "aria-live": "polite" },
        `Showing ${resources.length} of ${data.resources.length}`)
    ),
    data.resources.length > 0 && h("h3", null, apply ? "Resources" : "Resource changes"),
    data.resources.length > 0 && resources.length === 0 && h("p", { className: "tfdv-empty" }, "No matching resource changes."),
    resources.map((entry) => h(ResourceCard, { key: cardKey(entry), entry, showUnchanged, open: openFor(entry) })),
    applyOutputs.length > 0 && h("h3", null, "Outputs"),
    applyOutputs.length > 0 && h("pre", { className: "tfdv-pre tfdv-block" },
      applyOutputs.map((output) => `${output.name} = ${outputValueText(output)}`).join("\n")),
    !apply?.outputs && data.outputs.length > 0 && h("h3", null, apply ? "Planned changes to outputs" : "Changes to outputs"),
    !apply?.outputs && data.outputs.length > 0 && h("div", { className: "tfdv-block" },
      h(Lines, { lines: outputLines(data.outputs, { showUnchanged }) })),
    data.drift.length > 0 && h("details", { className: "tfdv-section" },
      h("summary", null, `Objects changed outside of Terraform (${data.drift.length})`),
      h("p", { className: "tfdv-section-note" },
        "Terraform detected these changes while refreshing state. They are not actions of this plan, but they may explain the planned changes."),
      data.drift.map((entry) => h(ResourceCard, { key: cardKey(entry), entry, showUnchanged, open: openFor(entry), drift: true })))
  );
}

// `plan` is a parsed `terraform show -json` plan, or the text output of `terraform plan`.
// `apply` is the output of `terraform apply -json` or `terraform apply`; with
// it, the viewer shows the result of the apply and uses `plan` for attributes.
export type TerraformDiffViewerProps =
  | { plan: string | Plan; apply?: undefined; interactive?: boolean; theme?: ViewerTheme }
  | { apply: string; plan?: string | Plan; interactive?: boolean; theme?: ViewerTheme };

export function TerraformDiffViewer(props: TerraformDiffViewerProps) {
  const { interactive = true, theme } = props;
  const data = props.apply != null ? prepareApply(props.apply, { plan: props.plan }) : prepare(props.plan);
  return h(ViewerContent, { data, interactive, theme });
}

export { prepare, prepareApply, preparePlan } from "./plan.ts";
export { parseApplyLog } from "./apply.ts";
export { parsePlanText } from "./text.ts";
export { viewerCss } from "./styles.ts";
