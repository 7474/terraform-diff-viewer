import React, { useState } from "react";
import { preparePlan } from "./plan.js";

const h = React.createElement;
const labels = {
  create: "Create",
  update: "Change",
  delete: "Delete",
  import: "Import",
  forget: "Remove",
  replace: "Replace",
  read: "Read",
};

function display(value) {
  return value === undefined ? "(not present)" : JSON.stringify(value, null, 2);
}

export function ViewerContent({ data, interactive = false }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const resources = data.resources.filter((resource) =>
    resource.address.toLowerCase().includes(query.toLowerCase()) &&
    (filter === "all" || resource.kinds.includes(filter))
  );
  return h("section", { className: "terraform-diff-viewer" },
    h("h2", null, "Terraform plan"),
    h("p", null, `${data.resources.length} changed resource(s)`),
    h("ul", null, Object.entries(labels).map(([key, label]) =>
      h("li", { key }, `${label}: ${data.counts[key]}`)
    )),
    interactive && h("div", null,
      h("label", null, "Search resources ", h("input", {
        type: "search", value: query, onChange: (event) => setQuery(event.target.value),
      })),
      " ",
      h("label", null, "Action ", h("select", {
        value: filter, onChange: (event) => setFilter(event.target.value),
      }, h("option", { value: "all" }, "All"),
      Object.entries(labels).map(([key, label]) => h("option", { value: key, key }, label))))
    ),
    h("h3", null, "Resources"),
    resources.length === 0 ? h("p", null, "No matching resource changes.") :
      resources.map((resource, index) => h("details", { key: `${resource.address}-${index}` },
        h("summary", null, `${resource.kinds.map((kind) => labels[kind]).join(", ")}: ${resource.address}`),
        h("h4", null, "Before"),
        h("pre", null, display(resource.before)),
        h("h4", null, "After"),
        h("pre", null, display(resource.after))
      ))
  );
}

export function TerraformDiffViewer({ plan, interactive = true }) {
  return h(ViewerContent, { data: preparePlan(plan), interactive });
}

export { preparePlan } from "./plan.js";
