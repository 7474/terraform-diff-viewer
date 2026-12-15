import React, { useState } from "react";
import { preparePlan } from "./plan.js";
import { outputLines, resourceBodyLines } from "./lines.js";
import { viewerCss } from "./styles.js";

const h = React.createElement;

export const labels = {
  create: "Create",
  update: "Update",
  delete: "Destroy",
  replace: "Replace",
  import: "Import",
  move: "Move",
  forget: "Forget",
  read: "Read",
};

const kindTitles = {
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

export function planSummary(counts) {
  const parts = [];
  if (counts.import) parts.push(`${counts.import} to import`);
  parts.push(`${counts.create} to add`, `${counts.update} to change`, `${counts.delete} to destroy`);
  if (counts.forget) parts.push(`${counts.forget} to forget`);
  return `Plan: ${parts.join(", ")}.`;
}

export function hasChanges(data) {
  return data.resources.length > 0 || data.outputs.length > 0;
}

export function isDestructive(entry) {
  return entry.action === "delete" || entry.action === "replace";
}

function Lines({ lines }) {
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

function Address({ address }) {
  const match = /^((?:module\.[^.[]+(?:\[[^\]]*\])?\.)*)(.*)$/.exec(address);
  return h("code", { className: "tfdv-addr" },
    match[1] ? h("span", { className: "tfdv-mod" }, match[1]) : null,
    match[2]);
}

const visibleKeys = 6;

// Changed top-level attributes, so that a collapsed card still says what changes.
function KeyList({ keys }) {
  const shown = keys.slice(0, visibleKeys);
  return h("span", { className: "tfdv-keys" },
    shown.map(({ key, replace }) => h("code", {
      key, className: replace ? "tfdv-key-rep" : undefined, title: replace ? "Forces replacement" : undefined,
    }, key)),
    keys.length > shown.length && h("span", null, `+${keys.length - shown.length}`));
}

function ResourceCard({ entry, showUnchanged, open, drift = false }) {
  const badges = [];
  if (drift) {
    badges.push([entry.action, entry.action === "delete" ? "Deleted outside Terraform" : "Changed outside Terraform"]);
  } else {
    badges.push([entry.action, entry.action === "noop" ? "No changes" : `${entry.marker.trim() || "·"} ${labels[entry.action]}`]);
    if (entry.action !== "import" && entry.kinds.includes("import")) badges.push(["import", labels.import]);
    if (entry.action !== "move" && entry.kinds.includes("move")) badges.push(["move", labels.move]);
  }
  const lines = resourceBodyLines(entry.diff, { showUnchanged });
  const sentence = entry.action === "move" ? `moved from ${entry.previousAddress}` : entry.sentence;
  return h("details", { className: `tfdv-res tfdv-res-${entry.action}`, id: `tfdv-${entry.id}`, open },
    h("summary", null,
      badges.map(([kind, text]) => h("span", { key: kind, className: `tfdv-badge tfdv-c-${kind}` }, text)),
      h(Address, { address: entry.address }),
      h("span", { className: "tfdv-sentence" }, sentence),
      entry.changedKeys.length > 0 && h(KeyList, { keys: entry.changedKeys }),
      entry.changed > 0 && (drift || entry.action === "update" || entry.action === "replace") && h("span", { className: "tfdv-stat" },
        `${entry.changed} change${entry.changed === 1 ? "" : "s"}`)
    ),
    entry.notes.length > 0 && h("ul", { className: "tfdv-notes" },
      entry.notes.map((note, index) => h("li", { key: index }, note))),
    lines.length > 0 ? h(Lines, { lines }) : h("p", { className: "tfdv-notes" }, "No attributes.")
  );
}

function matches(entry, query) {
  if (!query) return true;
  const needle = query.toLowerCase();
  return [entry.address, entry.previousAddress ?? ""].some((text) => text.toLowerCase().includes(needle));
}

export function ViewerContent({ data, interactive = false }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState([]);
  const [showUnchanged, setShowUnchanged] = useState(false);
  const [expansion, setExpansion] = useState({ epoch: 0, open: null });

  const resources = data.resources.filter((entry) =>
    matches(entry, query) && (selected.length === 0 || selected.some((kind) => entry.kinds.includes(kind)))
  );
  const destructive = data.resources.filter(isDestructive);
  const toggle = (kind) => setSelected((current) =>
    current.includes(kind) ? current.filter((item) => item !== kind) : [...current, kind]);
  const openFor = () => expansion.open ?? false;
  const cardKey = (entry) => `${entry.id}-${expansion.epoch}`;
  const meta = [
    data.meta.terraformVersion && `Terraform ${data.meta.terraformVersion}`,
    data.meta.fromText ? "from terraform plan text output" :
      data.meta.formatVersion && `JSON format ${data.meta.formatVersion}`,
    `${data.resources.length} resource${data.resources.length === 1 ? "" : "s"} with changes`,
  ].filter(Boolean).join(" · ");

  return h("section", { className: "tfdv" },
    h("style", { dangerouslySetInnerHTML: { __html: viewerCss } }),
    h("h2", null, "Terraform plan"),
    h("p", { className: "tfdv-meta" }, meta),
    data.meta.fromText && h("p", { className: "tfdv-text-note" }, textNote),
    data.meta.errored && h("p", { className: "tfdv-error", role: "alert" },
      "Planning failed. This plan is incomplete and must not be applied."),
    h("p", { className: "tfdv-summary" },
      hasChanges(data) ? h("strong", null, planSummary(data.counts)) :
        "No changes. Your infrastructure matches the configuration."),
    h("ul", { className: "tfdv-chips" }, Object.entries(labels).map(([kind, label]) => {
      const content = [h("span", { key: "l" }, label), h("b", { key: "c" }, data.counts[kind])];
      const props = { className: `tfdv-chip tfdv-c-${kind}`, title: kindTitles[kind] };
      return h("li", { key: kind }, interactive ?
        h("button", {
          ...props, type: "button", "aria-pressed": selected.includes(kind),
          disabled: data.counts[kind] === 0, onClick: () => toggle(kind),
        }, content) :
        h("span", props, content));
    })),
    destructive.length > 0 && h("div", { className: "tfdv-alert", role: "note" },
      h("strong", null, `${destructive.length} resource${destructive.length === 1 ? "" : "s"} will be destroyed or replaced`),
      h("ul", null, destructive.map((entry) => h("li", { key: entry.id },
        h("a", { href: `#tfdv-${entry.id}`, onClick: () => { document.getElementById(`tfdv-${entry.id}`).open = true; } }, h("code", null, `${entry.marker} ${entry.address}`)),
        ` ${entry.sentence}`)))),
    interactive && h("div", { className: "tfdv-toolbar" },
      h("input", {
        type: "search", value: query, placeholder: "Filter by address", "aria-label": "Filter by address",
        onChange: (event) => setQuery(event.target.value),
      }),
      h("label", null, h("input", {
        type: "checkbox", checked: showUnchanged, onChange: (event) => setShowUnchanged(event.target.checked),
      }), "Show all attributes"),
      h("button", { type: "button", onClick: () => setExpansion((e) => ({ epoch: e.epoch + 1, open: true })) }, "Expand all"),
      h("button", { type: "button", onClick: () => setExpansion((e) => ({ epoch: e.epoch + 1, open: false })) }, "Collapse all"),
      (selected.length > 0 || query) && h("button", {
        type: "button", onClick: () => { setSelected([]); setQuery(""); },
      }, "Clear filters"),
      h("span", { className: "tfdv-count", "aria-live": "polite" },
        `Showing ${resources.length} of ${data.resources.length}`)
    ),
    data.resources.length > 0 && h("h3", null, "Resource changes"),
    data.resources.length > 0 && resources.length === 0 && h("p", { className: "tfdv-empty" }, "No matching resource changes."),
    resources.map((entry) => h(ResourceCard, { key: cardKey(entry), entry, showUnchanged, open: openFor(entry) })),
    data.outputs.length > 0 && h("h3", null, "Changes to outputs"),
    data.outputs.length > 0 && h("div", { className: "tfdv-block" },
      h(Lines, { lines: outputLines(data.outputs, { showUnchanged }) })),
    data.drift.length > 0 && h("details", { className: "tfdv-section" },
      h("summary", null, `Objects changed outside of Terraform (${data.drift.length})`),
      h("p", { className: "tfdv-section-note" },
        "Terraform detected these changes while refreshing state. They are not actions of this plan, but they may explain the planned changes."),
      data.drift.map((entry) => h(ResourceCard, { key: cardKey(entry), entry, showUnchanged, open: openFor(entry), drift: true })))
  );
}

// `plan` is a parsed `terraform show -json` plan, or the text output of `terraform plan`.
export function TerraformDiffViewer({ plan, interactive = true }) {
  return h(ViewerContent, { data: preparePlan(plan), interactive });
}

export { preparePlan } from "./plan.js";
export { parsePlanText } from "./text.js";
export { viewerCss } from "./styles.js";
