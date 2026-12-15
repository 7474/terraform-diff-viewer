import { readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { preparePlan, ViewerContent } from "./index.js";

export function renderStaticHtml(plan) {
  return renderToStaticMarkup(React.createElement(ViewerContent, { data: preparePlan(plan) }));
}

export function renderInteractiveHtml(plan) {
  const data = preparePlan(plan);
  const markup = renderToString(React.createElement(ViewerContent, { data, interactive: true }));
  const json = JSON.stringify(data).replace(/[<>&\u2028\u2029]/g, (char) =>
    `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );
  const bundle = readFileSync(new URL("../dist/viewer.js", import.meta.url), "utf8")
    .replace(/<\/script/gi, "<\\/script");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Terraform plan</title>
<style>body{font-family:system-ui,sans-serif;max-width:70rem;margin:2rem auto;padding:0 1rem}pre{overflow:auto;background:#f4f4f4;padding:1rem}details{margin:.75rem 0}summary{cursor:pointer;overflow-wrap:anywhere}input,select{font:inherit}</style></head>
<body><main id="viewer">${markup}</main><script id="viewer-data" type="application/json">${json}</script><script>${bundle}</script></body></html>`;
}
