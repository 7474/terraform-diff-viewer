#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { renderInteractiveHtml, renderMarkdown, renderMarkdownHtml, renderStaticHtml } from "./html.js";

function main(args) {
  let format = "interactive";
  let output;
  let input;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      console.log("Usage: terraform-diff-viewer [--format interactive|static|markdown|markdown-html] [-o output] [plan.json]\nReads `terraform show -json` JSON or `terraform plan` text output.\nReads from stdin when no input file is provided.");
      return;
    } else if (arg === "--format" || arg === "-o" || arg === "--output") {
      if (!args[i + 1]) throw new Error(`Missing value for ${arg}`);
      if (arg === "--format") format = args[++i];
      else output = args[++i];
    } else if (arg.startsWith("-") || input) {
      throw new Error(`Unexpected argument: ${arg}`);
    } else {
      input = arg;
    }
  }
  const renderers = {
    interactive: renderInteractiveHtml,
    static: renderStaticHtml,
    markdown: renderMarkdown,
    "markdown-html": renderMarkdownHtml,
  };
  if (!renderers[format]) throw new Error(`Unknown format: ${format}`);
  // JSON from `terraform show -json`, or the text output of `terraform plan`.
  const plan = readFileSync(input ?? 0, "utf8");
  const result = renderers[format](plan);
  if (output) writeFileSync(output, result);
  else process.stdout.write(result.endsWith("\n") ? result : `${result}\n`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`terraform-diff-viewer: ${error.message}`);
  process.exitCode = 1;
}
