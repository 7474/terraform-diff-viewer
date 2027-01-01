import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { prepare, ViewerContent } from "./index.ts";
import type { Plan, PrepareOptions, ViewerTheme } from "./types.ts";

export interface RenderOptions extends PrepareOptions {
  theme?: ViewerTheme;
}

// `input` is a plan or an apply log; `options.plan` is the plan of an apply log.
export function renderStaticHtml(input: string | Plan, options: RenderOptions = {}): string {
  return renderToStaticMarkup(React.createElement(ViewerContent, {
    data: prepare(input, options), theme: options.theme,
  }));
}

export function renderInteractiveHtml(input: string | Plan, options: RenderOptions = {}): string {
  const data = prepare(input, options);
  const theme = options.theme ?? "system";
  const markup = renderToString(React.createElement(ViewerContent, { data, interactive: true, theme }));
  const json = JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
  const bundle = readFileSync(new URL("../dist/viewer.js", import.meta.url), "utf8")
    .replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${data.apply ? "Terraform apply" : "Terraform plan"}</title>
<style>:root{color-scheme:light dark}body{margin:0}main{max-width:80rem;margin:0 auto;padding:1.5rem 1rem 3rem}
:root:has(.tfdv[data-theme=light]){color-scheme:light;background:#fff}:root:has(.tfdv[data-theme=dark]){color-scheme:dark;background:#0d1117}</style></head>
<body><main id="viewer" data-initial-theme="${theme}">${markup}</main><script id="viewer-data" type="application/json">${json}</script><script>${bundle}</script></body></html>`;
}

export { renderMarkdown, renderMarkdownHtml, type MarkdownOptions } from "./markdown.ts";
