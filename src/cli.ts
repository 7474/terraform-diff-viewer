#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { renderInteractiveHtml, renderMarkdown, renderMarkdownHtml, renderStaticHtml } from "./html.ts";
import type { Plan, PrepareOptions, ViewerTheme } from "./types.ts";

function main(args: string[]) {
  let format = "interactive";
  let output: string | undefined;
  let input: string | undefined;
  let plan: string | undefined;
  let theme: ViewerTheme | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      console.log([
        "Usage: terraform-diff-viewer [--format interactive|static|markdown|markdown-html] [--theme system|light|dark] [-o output] [--plan plan.json] [input]",
        "",
        "input is one of:",
        "  the JSON of `terraform show -json <planfile>`, or the text of `terraform plan`",
        "  the output of `terraform apply -json` or `terraform apply` (shows the result of the apply)",
        "Reads from stdin when no input file is provided.",
        "",
        "--plan  the applied plan, for the attribute values that an apply log leaves out",
        "--theme  HTML color theme (default: system; only interactive and static formats)",
      ].join("\n"));
      return;
    } else if (arg === "--format" || arg === "-o" || arg === "--output" || arg === "--plan" || arg === "--theme") {
      if (!args[i + 1]) throw new Error(`Missing value for ${arg}`);
      const value = args[++i]!;
      if (arg === "--format") format = value;
      else if (arg === "--plan") plan = readFileSync(value, "utf8");
      else if (arg === "--theme") {
        if (!["system", "light", "dark"].includes(value)) throw new Error(`Unknown theme: ${value}`);
        theme = value as ViewerTheme;
      }
      else output = value;
    } else if (arg.startsWith("-") || input) {
      throw new Error(`Unexpected argument: ${arg}`);
    } else {
      input = arg;
    }
  }
  const renderers: Record<string, (input: string | Plan, options: PrepareOptions) => string> = {
    interactive: renderInteractiveHtml,
    static: renderStaticHtml,
    markdown: renderMarkdown,
    "markdown-html": renderMarkdownHtml,
  };
  const render = renderers[format];
  if (!render) throw new Error(`Unknown format: ${format}`);
  if (theme && format !== "interactive" && format !== "static") {
    throw new Error("--theme is only supported for interactive and static formats");
  }
  // A plan (JSON or text), or the output of `terraform apply` (JSON lines or text).
  const source = readFileSync(input ?? 0, "utf8");
  const options: PrepareOptions = { plan };
  const result = format === "interactive" ? renderInteractiveHtml(source, { ...options, theme }) :
    format === "static" ? renderStaticHtml(source, { ...options, theme }) : render(source, options);
  if (output) writeFileSync(output, result);
  else process.stdout.write(result.endsWith("\n") ? result : `${result}\n`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`terraform-diff-viewer: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
