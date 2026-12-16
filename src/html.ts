import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { prepare, ViewerContent } from "./index.ts";
import type { Plan, PrepareOptions } from "./types.ts";

// `input` is a plan or an apply log; `options.plan` is the plan of an apply log.
export function renderStaticHtml(input: string | Plan, options: PrepareOptions = {}): string {
  return renderToStaticMarkup(React.createElement(ViewerContent, { data: prepare(input, options) }));
}

export function renderInteractiveHtml(input: string | Plan, options: PrepareOptions = {}): string {
  const data = prepare(input, options);
  const markup = renderToString(React.createElement(ViewerContent, { data, interactive: true }));
  const json = JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
  const bundle = readFileSync(new URL("../dist/viewer.js", import.meta.url), "utf8")
    .replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${data.apply ? "Terraform apply" : "Terraform plan"}</title>
<style>body{margin:0}main{max-width:80rem;margin:0 auto;padding:1.5rem 1rem 3rem}@media (prefers-color-scheme:dark){body{background:#0d1117}}</style></head>
<body><main id="viewer">${markup}</main><script id="viewer-data" type="application/json">${json}</script><script>${bundle}</script></body></html>`;
}

export { renderMarkdown, renderMarkdownHtml, type MarkdownOptions } from "./markdown.ts";
