import { language as bash } from "@twinkleplop/bash";
import { language as json } from "@twinkleplop/json";
import { language as toml } from "@twinkleplop/toml";
import { language as typescript } from "@twinkleplop/typescript";
import { language as yaml } from "@twinkleplop/yaml";

import type { Build } from "bongo";
import type { Fence } from "@bongo/markdown";

const NAMES: Record<string, string> = {
  bash: "Shell",
  json: "JSON",
  jsonc: "JSONC",
  sh: "Shell",
  toml: "TOML",
  ts: "TypeScript",
  typescript: "TypeScript",
  yaml: "YAML",
  yml: "YAML",
};

const ESCAPE: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (char) => ESCAPE[char]);

const span = (cls: string, html: string) =>
  `<span class="${cls}">${html}</span>`;

const pre = (lines: string[]) =>
  `<pre class="twinkleplop"><code>${lines.map((line) => span("l", line)).join("\n")}</code></pre>`;

const plainJSON = json();

/**
 * JSON with comments: twinkleplop's JSON, plus a `comment` token for `//` and
 * `/* *\/` outside strings, and a `property` token for each key.
 *
 * @example
 *   jsonc('{ "a": 1 } // note');
 */
function jsonc(code: string): string {
  let html = plainJSON(code).replace(
    /<span class="tok string">([^<]*)<\/span>(<span class="tok punctuation">:)/g,
    '<span class="tok property">$1</span>$2',
  );
  let depth = 0;
  return html.replace(
    /(<[^>]+>)|([^<]+)/g,
    (part, tag: string | undefined, text: string | undefined) => {
      if (tag) {
        if (tag.startsWith('<span class="tok')) depth++;
        else if (tag === "</span>" && depth) depth--;
        return tag;
      }
      if (depth || !text) return part;
      return text.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, (comment) =>
        span("tok comment", comment),
      );
    },
  );
}

const ARROW = '<span class="dm">→</span>';

/**
 * One line of bump's output, colored as the CLI colors it.
 *
 * @example
 *   line("BUMP core 1.2.0 → 1.3.0  (changed)");
 */
function line(raw: string): string {
  let text = escape(raw);
  if (text.startsWith("$ "))
    return `${span("p", "$")} ${span("c", text.slice(2))}`;

  let change = (rest: string) =>
    rest.replace(
      /(\S+) → (\S+)/,
      (_, from: string, to: string) =>
        `${span("dm", from)} ${ARROW} ${span("b gr", to)}`,
    );
  let label = /^(BUMP|EDIT|DONE|WARN|FAIL) (.*)$/.exec(text);
  if (label) {
    let [, name, rest] = label;
    let tag = span(
      `b ${({ BUMP: "bl", EDIT: "dm", DONE: "gr", WARN: "yl", FAIL: "rd" } as Record<string, string>)[name]}`,
      name,
    );
    if (name === "BUMP") {
      rest = rest.replace(
        /^(?:(\S+) )?(\S+ → \S+)(\s+)\((\w+)\)$/,
        (
          _,
          unit: string | undefined,
          versions: string,
          gap: string,
          reason: string,
        ) =>
          `${unit ? span("b", unit) + " " : ""}${change(versions)}${gap}${span("dm", `(${reason})`)}`,
      );
    } else if (name === "EDIT") {
      rest = change(rest);
    } else if (name === "DONE") {
      rest = rest.replace(
        /^Committed (\w+) /,
        (_, sha: string) => `Committed ${span("mg", sha)} `,
      );
    }
    return `${tag} ${rest}`;
  }

  let tagged = /^( {5})Tagged (.*)$/.exec(text);
  if (tagged)
    return `${tagged[1]}Tagged ${tagged[2]
      .split(", ")
      .map((name) => span("bl", name))
      .join(", ")}`;
  if (text.startsWith("     ")) return span("dm", text);
  if (text.startsWith("│")) return span("gutter", "│") + text.slice(1);
  return text;
}

/**
 * A run of bump in a terminal: each `$ ` line is a command, and the lines below
 * it are bump's output. FAIL and WARN blocks color their gutter in their own
 * color.
 *
 * @example
 *   consoleBlock("$ bump patch\nDONE Nothing to release");
 */
function consoleBlock(code: string): string {
  let tone = "";
  return pre(
    code
      .replace(/\n$/, "")
      .split("\n")
      .map((raw) => {
        if (/^(FAIL|WARN) /.test(raw))
          tone = raw.startsWith("FAIL") ? "rd" : "yl";
        else if (!raw.startsWith("│")) tone = "";
        let html = line(raw);
        return tone && raw.startsWith("│")
          ? html.replace(
              '<span class="gutter">',
              `<span class="gutter ${tone}">`,
            )
          : html;
      }),
  );
}

const HIGHLIGHTERS: Record<string, (code: string) => string> = {
  bash: bash(),
  console: consoleBlock,
  json: plainJSON,
  jsonc,
  toml: toml(),
  typescript: typescript(),
  yaml: yaml(),
};

const ALIASES: Record<string, string> = {
  sh: "bash",
  ts: "typescript",
  yml: "yaml",
};

/**
 * The highlighters for each fence language the docs use.
 *
 * @example
 *   markdown({ highlighter: twinkleplop({ languages }) });
 */
export const languages = { ...HIGHLIGHTERS, ...ALIASES };

/**
 * Highlight source code as a bare `<pre class="twinkleplop">` block.
 *
 * @example
 *   highlight('{ "independent": true }', "jsonc");
 */
export function highlight(code: string, lang: string): string {
  let fn = HIGHLIGHTERS[ALIASES[lang] ?? lang];
  if (!fn) throw new Error(`No highlighter for "${lang}"`);
  return fn(code);
}

const COPY = '<button class="copy" type="button" data-copy-code>Copy</button>';

/**
 * A terminal frame for `console` blocks, whose copy button copies the commands
 * alone; a title bar with the file name or language for other blocks.
 *
 * @example
 *   markdown({ highlighter, fence });
 */
export const fence: Fence = (html, block) => {
  if (block.lang === "console") {
    let commands = block.code
      .split("\n")
      .filter((text) => text.startsWith("$ "))
      .map((text) => text.slice(2))
      .join("\n");
    return `<figure class="term"><div class="bar"><span>Terminal</span><button class="copy" type="button" data-copy="${escape(commands)}">Copy</button></div>${html}</figure>`;
  }
  if (!block.lang)
    return `<figure class="code"><pre class="twinkleplop"><code>${escape(block.code)}</code></pre></figure>`;
  let label = block.filename
    ? `<span>${escape(block.filename)}</span><span class="lang">${escape(NAMES[block.lang] ?? block.lang)}</span>`
    : `<span>${NAMES[block.lang] ?? escape(block.lang)}</span>`;
  return `<figure class="code"><div class="bar">${label}${COPY}</div>${html}</figure>`;
};

// A code span this short never wraps, so a comma after it stays on its line.
const SHORT = 30;

/**
 * Let wide tables scroll, and mark each short code span and each table cell of
 * code spans alone, which stay on one line.
 *
 * @example
 *   $hooks: {
 *     transform;
 *   }
 */
export const transform: Build.Transform = (text, ctx) =>
  ctx.kind === "page"
    ? text
        .replace(
          /<table>[\s\S]*?<\/table>/g,
          (table) => `<div class="tbl">${table}</div>`,
        )
        .replace(
          /<td>((?:<code>[^<]*<\/code>(?:, )?){2,})<\/td>/g,
          '<td class="codes">$1</td>',
        )
        .replace(/<code>([^<]*)<\/code>/g, (whole, inner: string) =>
          inner.length > SHORT ? whole : `<code class="short">${inner}</code>`,
        )
    : text;
