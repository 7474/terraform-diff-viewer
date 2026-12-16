import React from "react";
import { hydrateRoot } from "react-dom/client";
import { ViewerContent } from "./index.ts";

const data = JSON.parse(document.getElementById("viewer-data")!.textContent!);
hydrateRoot(document.getElementById("viewer")!, React.createElement(ViewerContent, { data, interactive: true }));
