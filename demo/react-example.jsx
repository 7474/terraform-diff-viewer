import React from "react";
import { createRoot } from "react-dom/client";
import { TerraformDiffViewer } from "terraform-diff-viewer";

const plan = await fetch("./terraform-plan.json").then((response) =>
  response.json()
);

createRoot(document.getElementById("root")).render(
  <TerraformDiffViewer plan={plan} />
);
