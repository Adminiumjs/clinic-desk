/**
 * THE LITERAL GUARD: the patient side draws its type, corners, faces, shadows and colours from tokens only.
 *
 * A look (a built-in skin, or the owner's theme) restyles the patients' pages by setting tokens; a literal typed in a
 * screen is a part no look can reach, and a skin that "almost" restyles a page is worse than one that does not. So
 * every style value of the patient side is read here, through a condition's branches:
 *
 *   - a font size, a weight or a corner is a token (`var(--text-sm)`, `var(--weight-heavy)`,
 *     `var(--radius-control)`), a token with a small step (`calc(var(--text-xs) + 0.5px)`, at most 8 px), a heading's
 *     `clamp(token, Nvw, token)`, or one of a few plain values (`0`, `50%`, `inherit`);
 *   - a face is a token (`var(--rh-mono)`, the locked `var(--app-font-mono)`) or `inherit`;
 *   - a shadow is a token, `none`, or built of tokens only;
 *   - no string names a colour (a hex, `rgb(`/`hsl(`, or a colour's name), but the few listed in `ALLOWED`.
 *
 * Computed values (a tile's corners and initials from its size) are listed in `ALLOWED` by file and text. Delete an
 * entry when its literal goes; never widen one. The desk's own screens are not guarded: no look reaches them.
 * The sheets' token values themselves live in `tokens.css` and are checked by `tokens.test.ts`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

/** The patient side's code: its frame, its screens, and the shared parts they draw with. */
const FILES = [
  "src/components/PatientShell.tsx",
  "src/components/PatientOverlays.tsx",
  "src/components/ui.tsx",
  "src/screens/patient/BookingClosed.tsx",
  "src/screens/patient/CodeStep.tsx",
  "src/screens/patient/Confirm.tsx",
  "src/screens/patient/Details.tsx",
  "src/screens/patient/Faq.tsx",
  "src/screens/patient/Find.tsx",
  "src/screens/patient/Gated.tsx",
  "src/screens/patient/LegalBand.tsx",
  "src/screens/patient/LegalPage.tsx",
  "src/screens/patient/PreviewBand.tsx",
  "src/screens/patient/FindDay.tsx",
  "src/screens/patient/FindUs.tsx",
  "src/screens/patient/MyVisits.tsx",
  "src/screens/patient/NotFound.tsx",
  "src/screens/patient/Prefs.tsx",
  "src/screens/patient/Prices.tsx",
  "src/screens/patient/Register.tsx",
  "src/screens/patient/Sooner.tsx",
  "src/screens/patient/Team.tsx",
  "src/screens/patient/TextBox.tsx",
  "src/screens/patient/VerifyFlow.tsx",
  "src/screens/patient/law.tsx",
  "src/screens/patient/parts.tsx",
  "src/screens/patient/payParts.tsx",
];

/** The patient side's sheets (the token values themselves are `tokens.css`'s). */
const SHEETS = ["src/styles/rh.css", "src/styles/base.css"];

const SIZED = /^(fontSize|fontWeight|borderRadius|border(Top|Bottom)(Left|Right)Radius|border(Start|End)(Start|End)Radius)$/;
const FACE = /^fontFamily$/;
const SHADOW = /^(boxShadow|textShadow)$/;

const TOKEN = String.raw`var\(--[\w-]+\)`;
const STEP = String.raw`calc\(var\(--[\w-]+\) [+-] (\d+(?:\.\d+)?)px\)`;
const SIZE_VALUE = new RegExp(`^(${TOKEN}|${STEP}|clamp\\((${TOKEN}|${STEP}), [\\d.]+vw, (${TOKEN}|${STEP})\\)|0|50%|inherit)$`);
const COLOUR = /#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|lab|lch)\(|\b(white|black|red|blue|green|gray|grey)\b/i;

interface Allowed {
  file: string;
  /** The value's source text, exactly. */
  text: string;
  why: string;
}

const ALLOWED: Allowed[] = [
  { file: "src/components/ui.tsx", text: "size", why: "mono()'s size, a token string from every caller on the patient side (its default is one)" },
  { file: "src/components/ui.tsx", text: "weight", why: "mono()'s weight, a token string from every caller on the patient side (its default is one)" },
  { file: "src/components/ui.tsx", text: "titleSize", why: "a dialog's title size, a token string on the patient side (its default is one)" },
  { file: "src/components/ui.tsx", text: "Math.max(10, Math.round(size * 0.36))", why: "a clinician tile's initials, a share of the tile's own size" },
  { file: "src/components/ui.tsx", text: "Math.round(size * 0.32)", why: "a clinician tile's corners, a share of the tile's own size" },
  { file: "src/screens/patient/parts.tsx", text: "Math.round(size * 0.33)", why: "a clinician tile's corners, a share of the tile's own size" },
  { file: "src/components/ui.tsx", text: "radius", why: "a skeleton block's corners, passed as a token by its callers" },
  { file: "src/screens/patient/Details.tsx", text: '"#3b6fbd"', why: "the clinician tile's colour when the practice has no visit type yet: data, drawn as a tint" },
  { file: "src/screens/patient/MyVisits.tsx", text: '"#3b6fbd"', why: "the same fallback" },
  { file: "src/screens/patient/Prefs.tsx", text: '"#3b6fbd"', why: "the same fallback" },
  { file: "src/screens/patient/MyVisits.tsx", text: '"#5a5a65"', why: "a visit's dot when its type has gone: data, drawn as a tint" },
];

const isAllowed = (file: string, text: string) => ALLOWED.some((a) => a.file === file && a.text === text);

/** The values an expression can take: through parentheses and a condition's branches. */
function leaves(e: ts.Expression): ts.Expression[] {
  if (ts.isParenthesizedExpression(e)) return leaves(e.expression);
  if (ts.isConditionalExpression(e)) return [...leaves(e.whenTrue), ...leaves(e.whenFalse)];
  if (ts.isAsExpression(e)) return leaves(e.expression);
  return [e];
}

function problemsIn(file: string): string[] {
  const src = readFileSync(join(ROOT, file), "utf8");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const at = (n: ts.Node) => `${file}:${String(sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1)}`;
  const check = (name: string, value: ts.Expression) => {
    for (const leaf of leaves(value)) {
      const text = leaf.getText(sf);
      if (isAllowed(file, text)) continue;
      const str = ts.isStringLiteral(leaf) || ts.isNoSubstitutionTemplateLiteral(leaf) ? leaf.text : null;
      if (SIZED.test(name)) {
        if (ts.isNumericLiteral(leaf) && leaf.text === "0") continue;
        if (str === null || !SIZE_VALUE.test(str)) {
          out.push(`${at(leaf)} ${name}: ${text}`);
          continue;
        }
        const steps = [...str.matchAll(new RegExp(STEP, "g"))].map((m) => Number(m[1]));
        if (steps.some((d) => d > 8)) out.push(`${at(leaf)} ${name}: ${text} (a step over 8 px)`);
      } else if (FACE.test(name)) {
        if (str === null || !new RegExp(`^(${TOKEN}|inherit)$`).test(str)) out.push(`${at(leaf)} ${name}: ${text}`);
      } else if (SHADOW.test(name)) {
        if (str === null || !(str === "none" || new RegExp(`^${TOKEN}$`).test(str) || !COLOUR.test(str))) out.push(`${at(leaf)} ${name}: ${text}`);
      }
    }
  };
  const visit = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && (ts.isIdentifier(n.name) || ts.isStringLiteral(n.name))) check(n.name.text, n.initializer);
    if (ts.isShorthandPropertyAssignment(n) && SIZED.test(n.name.text)) check(n.name.text, n.name);
    // A string naming a colour, anywhere (a style, a helper's argument, a template): only the listed fallbacks.
    if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) && COLOUR.test(n.text)) {
      const parentText = ts.isStringLiteral(n) ? n.getText(sf) : n.text;
      const importPath = ts.isImportDeclaration(n.parent) || ts.isExportDeclaration(n.parent);
      if (!importPath && !isAllowed(file, parentText) && !/^(data|aria)-|^[\w-]+\.(ts|tsx)$/.test(n.text)) out.push(`${at(n)} a colour: ${parentText}`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Every declaration of a sheet, outside its custom properties' definitions. */
function sheetProblems(file: string): string[] {
  const css = readFileSync(join(ROOT, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const out: string[] = [];
  for (const block of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = block[1]!.trim();
    if (/^@font-face|^:root|^@media/.test(selector) || /^\d+%|^(from|to)$/.test(selector)) continue;
    for (const d of block[2]!.matchAll(/([\w-]+)\s*:\s*([^;]+);?/g)) {
      const [prop, value] = [d[1]!, d[2]!.replace(/!important/, "").trim()];
      if (prop.startsWith("--")) {
        if (COLOUR.test(value)) out.push(`${file} ${selector} ${prop}: ${value}`);
        continue;
      }
      if (/^(font-size|font-weight|border(-[\w]+)?-radius)$/.test(prop) && !SIZE_VALUE.test(value) && !/^(normal|bold)$/.test(value)) out.push(`${file} ${selector} ${prop}: ${value}`);
      if (prop === "font-family" && !/^(var\(--[\w-]+\)|inherit)$/.test(value)) out.push(`${file} ${selector} ${prop}: ${value}`);
      if (COLOUR.test(value)) out.push(`${file} ${selector} ${prop}: ${value}`);
    }
  }
  return out;
}

describe("the patient side's literal guard", () => {
  for (const file of FILES) {
    it(`${file} draws type, corners, faces, shadows and colours from tokens`, () => {
      expect(problemsIn(file)).toEqual([]);
    });
  }
  for (const file of SHEETS) {
    it(`${file} draws type, corners, faces and colours from tokens`, () => {
      expect(sheetProblems(file)).toEqual([]);
    });
  }
  it("lists only what is still there", () => {
    for (const a of ALLOWED) expect(readFileSync(join(ROOT, a.file), "utf8"), `${a.file}: ${a.text}`).toContain(a.text);
  });
});
