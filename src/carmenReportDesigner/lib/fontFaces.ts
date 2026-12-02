/**
 * Registers an @font-face for every catalogue family so the canvas draws the same font files the
 * PDF embeds. Once per page; the browser downloads a face only when text uses it.
 */
import { FONT_FAMILIES, fontFileName } from "../engine/fontFamilies";

/** Designer-private CSS family name: the app's own font stacks (e.g. Tailwind font-mono) must never match our @font-face. */
export const cssFontFamily = (name: string): string => `RD ${name}`;

export function ensureFontFaces(assetBaseUrl: string): void {
  if (typeof document === "undefined") return;
  if (document.querySelector("style[data-rd-fonts]")) return;
  const base = assetBaseUrl.endsWith("/") ? assetBaseUrl : `${assetBaseUrl}/`;
  const css = FONT_FAMILIES.flatMap((def) =>
    def.styles.map((style) => {
      const bold = style === "bold" || style === "boldItalic";
      const italic = style === "italic" || style === "boldItalic";
      return (
        `@font-face{font-family:"${cssFontFamily(def.name)}";font-weight:${bold ? 700 : 400};` +
        `font-style:${italic ? "italic" : "normal"};font-display:swap;` +
        `src:url("${base}fonts/${def.dir}/${fontFileName(def, style)}")}`
      );
    }),
  ).join("\n");
  const el = document.createElement("style");
  el.setAttribute("data-rd-fonts", "");
  el.textContent = css;
  document.head.appendChild(el);
}
