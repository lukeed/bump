import * as gl from "./gl";

type Item = { node: Text; text: string; settle: number[] };

const RAMP = ".:-=+*#%&@$";

/**
 * Decode the text of `root` in place: each character cycles through random
 * glyphs, then settles on its own, in a sweep from left to right. Spaces stay
 * put, so a monospace layout never shifts. Does nothing under reduced motion.
 *
 * @example
 *   decode(document.querySelector("pre"));
 */
export function decode(
  root: Element,
  spread = 700,
  jitter = 260,
  fps = 30,
): void {
  if (gl.reduced()) return;
  let walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let items: Item[] = [],
    columns = new Map<Element, number>(),
    widest = 1;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!(node instanceof Text)) continue;
    let line = node.parentElement?.closest(".l") ?? root;
    let col = columns.get(line) ?? 0;
    columns.set(line, col + node.data.length);
    widest = Math.max(widest, col + node.data.length);
    items.push({
      node,
      text: node.data,
      settle: [...node.data].map((_, i) => col + i),
    });
  }
  for (let item of items) {
    item.settle = item.settle.map(
      (col) => 60 + (col / widest) * spread + Math.random() * jitter,
    );
  }
  let start = performance.now(),
    last = 0;
  let frame = (now: number) => {
    let t = now - start;
    if (now - last < 1000 / fps) return void requestAnimationFrame(frame);
    last = now;
    let busy = false;
    for (let { node, text, settle } of items) {
      let out = "";
      for (let i = 0; i < text.length; i++) {
        let ch = text[i];
        if (ch === " " || ch === "\n" || t >= settle[i]) out += ch;
        else {
          busy = true;
          out += RAMP[Math.floor(Math.random() * RAMP.length)];
        }
      }
      node.data = out;
    }
    if (busy) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
