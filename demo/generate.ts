import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Marked } from "marked";
import { buildSync } from "esbuild";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderInteractiveHtml, renderMarkdown, renderMarkdownHtml, renderStaticHtml } from "../src/html.ts";
import { TerraformDiffViewer } from "../src/index.ts";

const plan = JSON.parse(readFileSync(new URL("./terraform-plan.json", import.meta.url), "utf8"));
const write = (name: string, content: string) => writeFileSync(new URL(`./${name}`, import.meta.url), content);
const pageStyle = "body{margin:0}main{max-width:80rem;margin:0 auto;padding:1.5rem 1rem 3rem}@media (prefers-color-scheme:dark){body{background:#0d1117}}";

buildSync({ entryPoints: ["demo/playground.ts"], bundle: true, minify: true, platform: "browser", outfile: "demo/playground.js" });

write("static.html", renderStaticHtml(plan));
write("interactive.html", renderInteractiveHtml(plan));

// The result of applying the plan: `terraform apply -json` with the plan for attributes.
const apply = readFileSync(new URL("./terraform-apply.jsonl", import.meta.url), "utf8");
write("apply.html", renderInteractiveHtml(apply, { plan }));
write("apply.md", renderMarkdown(apply, { plan }));

const component = renderToStaticMarkup(
  React.createElement(TerraformDiffViewer, { plan, interactive: false })
);
write("react.html", `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Terraform plan — React component</title>
<style>${pageStyle}</style></head>
<body><main>${component}</main></body></html>`);

// Markdown outputs, both as raw Markdown and rendered the way GitHub shows
// them in a pull request comment (GitHub's CSS, diff highlighting and alerts).
const escapeHtml = (text: string) => text.replace(/[&<>"]/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as Record<string, string>)[char]!);
const diffClasses: Record<string, string> = { "+": "pl-mi1", "-": "pl-md", "!": "pl-mc" };
const marked = new Marked({
  gfm: true,
  renderer: {
    code({ text, lang }) {
      const lines = text.split("\n").map((line) => {
        const cls = lang === "diff" ? diffClasses[line[0] ?? ""] : undefined;
        return cls ? `<span class="${cls}">${escapeHtml(line)}</span>` : escapeHtml(line);
      });
      return `<div class="highlight highlight-source-${escapeHtml(lang ?? "text")}"><pre>${lines.join("\n")}</pre></div>\n`;
    },
  },
});
const alertTitles: Record<string, string> = { NOTE: "Note", TIP: "Tip", IMPORTANT: "Important", WARNING: "Warning", CAUTION: "Caution" };
function githubAlerts(html: string) {
  return html.replace(/<blockquote>\n<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\n?([\s\S]*?)<\/blockquote>/g,
    (_, type: string, body: string) => `<div class="markdown-alert markdown-alert-${type.toLowerCase()}"><p class="markdown-alert-title">${alertTitles[type]}</p><p>${body}</div>`);
}
const require = createRequire(import.meta.url);
const githubCss = readFileSync(require.resolve("github-markdown-css/github-markdown.css"), "utf8");

const markdownPages = [
  ["plan.md", "markdown.html", "Markdown (diff code blocks)", renderMarkdown(plan), "markdown-html.html", "HTML tables"],
  ["plan-html.md", "markdown-html.html", "Markdown (HTML tables)", renderMarkdownHtml(plan), "markdown.html", "diff code blocks"],
  ["apply.md", "apply-markdown.html", "Markdown of an apply result", renderMarkdown(apply, { plan }), "markdown.html", "plan"],
];
for (const [source, page, title, markdown, otherPage, otherTitle] of markdownPages) {
  write(source, markdown);
  write(page, `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Terraform plan — ${title}</title>
<style>${githubCss}
body{margin:0;background:#fff}@media (prefers-color-scheme:dark){body{background:#0d1117}}
main{max-width:60rem;margin:0 auto;padding:1.5rem 1rem 3rem}
.demo-note{font:14px/1.5 system-ui,sans-serif;color:#59636e;border-bottom:1px solid #d1d9e0;padding-bottom:.75rem;margin-bottom:1.5rem}
.demo-note a{color:#0969da}
.markdown-body{border:1px solid #d1d9e0;border-radius:6px;padding:1rem 1.5rem}
@media (prefers-color-scheme:dark){.demo-note{color:#9198a1;border-color:#3d444d}.demo-note a{color:#4493f8}.markdown-body{border-color:#3d444d}}</style></head>
<body><main><p class="demo-note">${title}: <a href="./${source}">${source}</a> rendered as a GitHub pull request comment.
See also the <a href="./${otherPage}">${otherTitle}</a> version.</p>
<article class="markdown-body">
${githubAlerts(marked.parse(markdown, { async: false }))}
</article></main></body></html>`);
}

console.log("Generated demo/static.html, interactive.html, react.html, apply.html, plan.md, plan-html.md, apply.md, markdown.html, markdown-html.html and apply-markdown.html");
