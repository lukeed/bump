type Entry = {
  title: string;
  path: string;
  group: string;
  summary: string;
  headings: [id: string, text: string][];
};

type Hit = {
  href: string;
  title: string;
  context: string;
  score: number;
};

let index: Promise<Entry[]> | undefined;
let hits: Hit[] = [];
let active = 0;

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
}

function mark(text: string, words: string[]): string {
  let html = escape(text);
  for (let word of words)
    html = html.replace(
      new RegExp(`(${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi"),
      "<mark>$1</mark>",
    );
  return html;
}

function score(text: string, words: string[], weight: number): number {
  let lower = text.toLowerCase();
  return words.every((word) => lower.includes(word))
    ? weight + (lower.startsWith(words[0]) ? 1 : 0)
    : 0;
}

function find(entries: Entry[], query: string): Hit[] {
  let words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  let out: Hit[] = [];
  for (let entry of entries) {
    let page = score(entry.title, words, 6) || score(entry.summary, words, 2);
    if (page)
      out.push({
        href: entry.path,
        title: entry.title,
        context: entry.group,
        score: page,
      });
    for (let [id, text] of entry.headings) {
      let found = score(text, words, 4);
      if (found)
        out.push({
          href: `${entry.path}#${id}`,
          title: text,
          context: entry.title,
          score: found,
        });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 8);
}

function dialog(): HTMLDialogElement | null {
  return document.querySelector<HTMLDialogElement>("#find");
}

function select(next: number): void {
  let links =
    dialog()?.querySelectorAll<HTMLAnchorElement>("[role=option]") ?? [];
  active = Math.max(0, Math.min(next, links.length - 1));
  links.forEach((link, i) =>
    link.setAttribute("aria-selected", String(i === active)),
  );
  links[active]?.scrollIntoView({ block: "nearest" });
}

async function render(query: string): Promise<void> {
  let box = dialog();
  if (!box) return;
  index ??= fetch("/search.json").then((res) => res.json());
  let words = query.toLowerCase().split(/\s+/).filter(Boolean);
  hits = find(await index, query);
  let list = box.querySelector("ol");
  let empty = box.querySelector("p");
  if (!list || !empty) return;
  list.innerHTML = hits
    .map(
      (hit, i) =>
        `<li><a id="hit-${i}" role="option" href="${hit.href}"><b>${mark(hit.title, words)}</b><small>${escape(hit.context)}</small></a></li>`,
    )
    .join("");
  empty.hidden = hits.length > 0;
  empty.textContent = words.length
    ? "No pages match."
    : "Type to search page titles and sections.";
  select(0);
}

/**
 * Open the search dialog, and select its query.
 *
 * @example
 *   button.onclick = open;
 */
export function open(): void {
  let box = dialog();
  if (!box || box.open) return;
  box.showModal();
  let input = box.querySelector("input");
  if (!input) return;
  input.select();
  render(input.value);
}

/**
 * Handle the search keys: ⌘K, Ctrl+K, and / open the dialog; the arrows and
 * Enter pick a result. Returns whether it handled the key.
 *
 * @example
 *   document.addEventListener("keydown", (event) => key(event, navigate));
 */
export function key(
  event: KeyboardEvent,
  go: (href: string) => unknown,
): boolean {
  let box = dialog();
  let typing =
    event.target instanceof HTMLElement &&
    (event.target.isContentEditable ||
      /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName));
  if (
    (event.key === "k" && (event.metaKey || event.ctrlKey)) ||
    (event.key === "/" && !typing)
  ) {
    event.preventDefault();
    open();
    return true;
  }
  if (!box?.open) return false;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    select(active + (event.key === "ArrowDown" ? 1 : -1));
    return true;
  }
  if (event.key === "Enter" && hits[active]) {
    event.preventDefault();
    box.close();
    go(hits[active].href);
    return true;
  }
  return false;
}

/**
 * Search as the visitor types, and close the dialog on a click outside it, on
 * its close button, or on a result.
 *
 * @example
 *   listen();
 */
export function listen(): void {
  document.addEventListener("input", (event) => {
    if (
      event.target instanceof HTMLInputElement &&
      event.target.closest("#find")
    )
      render(event.target.value);
  });
  document.addEventListener("click", (event) => {
    let box = dialog();
    let target = event.target instanceof Element ? event.target : null;
    if (!box?.open || !target) return;
    if (target === box || target.closest("[data-close], [role=option]"))
      box.close();
  });
}
