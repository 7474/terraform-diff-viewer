#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { renderInteractiveHtml, renderStaticHtml } from "./html.js";

function main(args) {
  let format = "interactive";
  let output;
  let input;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--help" || arg === "-h") {
      console.log("Usage: terraform-diff-viewer [--format static|interactive] [-o output.html] [plan.json]\nReads JSON from stdin when no input file is provided.");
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
  if (format !== "static" && format !== "interactive") throw new Error(`Unknown format: ${format}`);
  const plan = JSON.parse(readFileSync(input ?? 0, "utf8"));
  const html = format === "static" ? renderStaticHtml(plan) : renderInteractiveHtml(plan);
  if (output) writeFileSync(output, html);
  else process.stdout.write(`${html}\n`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`terraform-diff-viewer: ${error.message}`);
  process.exitCode = 1;
}
