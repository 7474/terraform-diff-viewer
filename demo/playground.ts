import React from "react";
import { createRoot } from "react-dom/client";
import { ViewerContent } from "../src/index.ts";
import { prepareInput } from "./prepare-input.ts";

const form = document.querySelector<HTMLFormElement>("#form")!;
const input = document.querySelector<HTMLTextAreaElement>("#input")!;
const plan = document.querySelector<HTMLTextAreaElement>("#plan")!;
const submit = document.querySelector<HTMLButtonElement>("#submit")!;
const error = document.querySelector<HTMLElement>("#error")!;
const root = createRoot(document.querySelector<HTMLElement>("#viewer")!);
let pendingFiles = 0;
let revision = 0;

function bindFile(selector: string, target: HTMLTextAreaElement) {
  const fileInput = document.querySelector<HTMLInputElement>(selector)!;
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    pendingFiles++;
    submit.disabled = true;
    error.textContent = "";
    try {
      target.value = await file.text();
    } catch (cause) {
      error.textContent = `ファイルを読み込めませんでした: ${cause instanceof Error ? cause.message : String(cause)}`;
    } finally {
      pendingFiles--;
      submit.disabled = pendingFiles > 0;
      fileInput.value = "";
    }
  });
}

bindFile("#input-file", input);
bindFile("#plan-file", plan);

form.addEventListener("submit", (event) => {
  event.preventDefault();
  error.textContent = "";
  root.render(null);
  try {
    const data = prepareInput(input.value, plan.value);
    root.render(React.createElement(ViewerContent, { key: ++revision, data, interactive: true }));
  } catch (cause) {
    error.textContent = `表示できませんでした: ${cause instanceof Error ? cause.message : String(cause)}`;
  }
});
