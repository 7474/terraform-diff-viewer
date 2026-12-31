import { prepare, preparePlan } from "../src/index.ts";
import { isPlanText } from "../src/text.ts";
import type { PreparedData } from "../src/types.ts";

function checkTextPlan(input: string, data: PreparedData) {
  const text = input.replace(/\x1b\[[0-9;]*m/g, "");
  if (isPlanText(input) && !data.resources.length && !data.outputs.length && !data.drift.length &&
      !/\bNo changes\./.test(text)) {
    throw new Error("Terraformのplan出力を認識できませんでした。");
  }
}

export function prepareInput(input: string, plan: string): PreparedData {
  if (!input.trim()) throw new Error("planまたはapplyの出力を入力してください。");
  if (plan.trim()) checkTextPlan(plan, preparePlan(plan));
  const data = prepare(input, plan.trim() ? { plan } : {});
  if (!data.apply) checkTextPlan(input, data);
  return data;
}
