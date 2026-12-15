#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { renderInteractiveHtml, renderMarkdown, renderMarkdownHtml, renderStaticHtml } from "./html.js";

function main(args) {
  let format = "interactive";
  let output;
  let input;
  let plan;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      console.log([
        "Usage: terraform-diff-viewer [--format interactive|static|markdown|markdown-html] [-o output] [--plan plan.json] [input]",
        "",
        "input is one of:",
        "  the JSON of `terraform show -json <planfile>`, or the text of `terraform plan`",
        "  the output of `terraform apply -json` or `terraform apply` (shows the result of the apply)",
        "Reads from stdin when no input file is provided.",
        "",
        "--plan  the applied plan, for the attribute values that an apply log leaves out",
      ].join("\n"));
      return;
    } else if (arg === "--format" || arg === "-o" || arg === "--output" || arg === "--plan") {
      if (!args[i + 1]) throw new Error(`Missing value for ${arg}`);
      if (arg === "--format") format = args[++i];
      else if (arg === "--plan") plan = readFileSync(args[++i], "utf8");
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
  // A plan (JSON or text), or the output of `terraform apply` (JSON lines or text).
  const result = renderers[format](readFileSync(input ?? 0, "utf8"), { plan });
  if (output) writeFileSync(output, result);
  else process.stdout.write(result.endsWith("\n") ? result : `${result}\n`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`terraform-diff-viewer: ${error.message}`);
  process.exitCode = 1;
}
