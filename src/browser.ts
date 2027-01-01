import React from "react";
import { hydrateRoot } from "react-dom/client";
import { ViewerContent } from "./index.ts";

const data = JSON.parse(document.getElementById("viewer-data")!.textContent!);
const root = document.getElementById("viewer")!;
hydrateRoot(root, React.createElement(ViewerContent, {
  data, interactive: true, theme: root.dataset.initialTheme as "system" | "light" | "dark",
}));
