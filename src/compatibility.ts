import { supportsHighlightApi } from "./renderers/highlightRenderer";

export function getPreferredRenderMode(mode: "auto" | "modern" | "classic"): "modern" | "classic" {
  if (mode === "classic") {
    return "classic";
  }

  if (mode === "modern") {
    return supportsHighlightApi() ? "modern" : "classic";
  }

  return supportsHighlightApi() ? "modern" : "classic";
}
