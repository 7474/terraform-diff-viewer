import { readFileSync, writeFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderInteractiveHtml, renderMarkdown, renderStaticHtml } from "../src/html.js";
import { TerraformDiffViewer } from "../src/index.js";

const plan = JSON.parse(readFileSync(new URL("./terraform-plan.json", import.meta.url), "utf8"));
const write = (name, content) => writeFileSync(new URL(`./${name}`, import.meta.url), content);

write("static.html", renderStaticHtml(plan));
write("interactive.html", renderInteractiveHtml(plan));
write("plan.md", renderMarkdown(plan));

// The result of applying the plan: `terraform apply -json` with the plan for attributes.
const apply = readFileSync(new URL("./terraform-apply.jsonl", import.meta.url), "utf8");
write("apply.html", renderInteractiveHtml(apply, { plan }));
write("apply.md", renderMarkdown(apply, { plan }));

const component = renderToStaticMarkup(
  React.createElement(TerraformDiffViewer, { plan, interactive: false })
);
write("react.html", `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Terraform plan — React component</title>
<style>body{margin:0}main{max-width:80rem;margin:0 auto;padding:1.5rem 1rem 3rem}@media (prefers-color-scheme:dark){body{background:#0d1117}}</style></head>
<body><main>${component}</main></body></html>`);

console.log("Generated demo/static.html, demo/interactive.html, demo/react.html, demo/plan.md, demo/apply.html, and demo/apply.md");
