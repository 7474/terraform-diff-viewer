import { readFileSync, writeFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderInteractiveHtml, renderStaticHtml } from "../src/html.js";
import { TerraformDiffViewer } from "../src/index.js";

const plan = JSON.parse(readFileSync(new URL("./terraform-plan.json", import.meta.url), "utf8"));
const write = (name, content) => writeFileSync(new URL(`./${name}`, import.meta.url), content);

write("static.html", renderStaticHtml(plan));
write("interactive.html", renderInteractiveHtml(plan));

const component = renderToStaticMarkup(
  React.createElement(TerraformDiffViewer, { plan, interactive: false })
);
write("react.html", `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Terraform plan — React component</title>
<style>body{font-family:system-ui,sans-serif;max-width:70rem;margin:2rem auto;padding:0 1rem}pre{overflow:auto;background:#f4f4f4;padding:1rem}details{margin:.75rem 0}summary{cursor:pointer;overflow-wrap:anywhere}</style></head>
<body><main>${component}</main></body></html>`);

console.log("Generated demo/static.html, demo/interactive.html, and demo/react.html");
