import { navigate, on } from "bongo/client";

import * as demo from "./demo";
import * as horizon from "./fx/horizon";
import * as pulse from "./fx/pulse";
import * as search from "./search";

type Disposable = { dispose(): void };

let root = document.documentElement;
let live = new Map<Element, Disposable>();

function mount(): void {
  for (let [el, fx] of live) {
    if (el.isConnected) continue;
    fx.dispose();
    live.delete(el);
  }
  for (let canvas of document.querySelectorAll<HTMLCanvasElement>(
    "canvas[data-horizon]",
  )) {
    if (live.has(canvas)) continue;
    if (canvas.dataset.horizon === "band")
      live.set(canvas, horizon.band(canvas));
    else live.set(canvas, demo.mount(canvas));
  }
}

function toggle(name: string, button: Element): void {
  let bar = document.querySelector(".subbar");
  if (bar)
    document.body.style.setProperty(
      "--below",
      bar.getBoundingClientRect().bottom + "px",
    );
  let open = document.body.classList.toggle(name);
  button.setAttribute("aria-expanded", String(open));
  if (!open) return;
  for (let other of ["nav-open", "toc-open"].filter((other) => other !== name))
    document.body.classList.remove(other);
  for (let pill of document.querySelectorAll(".subbar [aria-expanded]"))
    if (pill !== button) pill.setAttribute("aria-expanded", "false");
}

function done(button: HTMLElement, label?: string): void {
  button.classList.add("done");
  if (label) button.textContent = label;
  setTimeout(() => {
    button.classList.remove("done");
    if (label) button.textContent = "Copy";
  }, 1400);
}

function wave(card: HTMLElement, button: HTMLElement): void {
  let fx = pulse.pulse(card, {
    hue: 80,
    span: -190,
    press: "--t-surface",
    onSwap: () => done(button, "Copied"),
    onDone: () => fx.dispose(),
  });
  fx.fire(button);
}

function menu(open: boolean, focus = open): void {
  let button = document.querySelector<HTMLElement>("[data-copy-menu]");
  let list = document.getElementById("cp-menu");
  if (!button || !list || list.hidden === !open) return;
  button.setAttribute("aria-expanded", String(open));
  list.hidden = !open;
  if (focus)
    (open
      ? list.querySelector<HTMLElement>("[role=menuitem]")
      : button
    )?.focus();
}

function markdown(href: string): Promise<Blob> {
  return fetch(href)
    .then((res) => {
      if (!res.ok) throw new Error(`Cannot read ${href}: ${res.status}`);
      return res.text();
    })
    .then((text) => new Blob([text], { type: "text/plain" }));
}

function copyPage(href: string): void {
  let main = document.querySelector<HTMLElement>(".cp-main");
  // Safari allows a clipboard write only while the click is current, so the fetch goes inside the write.
  let write =
    typeof ClipboardItem === "undefined"
      ? markdown(href)
          .then((blob) => blob.text())
          .then((text) => navigator.clipboard.writeText(text))
      : navigator.clipboard.write([
          new ClipboardItem({ "text/plain": markdown(href) }),
        ]);
  menu(false);
  write.then(
    () => {
      main?.classList.add("done");
      setTimeout(() => main?.classList.remove("done"), 1600);
    },
    (err) => console.error(err),
  );
}

function spy(): void {
  let links = [...document.querySelectorAll<HTMLAnchorElement>(".toc a")];
  if (!links.length) return;
  let line = innerHeight * 0.3,
    at = 0;
  links.forEach((link, i) => {
    let heading = document.getElementById(
      decodeURIComponent(link.hash.slice(1)),
    );
    if (heading && heading.getBoundingClientRect().top <= line) at = i;
  });
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 2)
    at = links.length - 1;
  links.forEach((link, i) => {
    if (i === at) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

function current(): void {
  let path = location.pathname;
  let docs = !!document.querySelector(".doc");
  for (let link of document.querySelectorAll<HTMLAnchorElement>(".side a")) {
    if (link.pathname === path) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  for (let link of document.querySelectorAll<HTMLAnchorElement>(".links a")) {
    let own = ["/config/", "/cli/", "/api/"].includes(link.pathname);
    let on = own
      ? link.pathname === path
      : docs && !["/config/", "/cli/", "/api/"].includes(path);
    if (on) link.setAttribute("aria-current", own ? "page" : "true");
    else link.removeAttribute("aria-current");
  }
}

document.addEventListener("click", (event) => {
  let target = event.target instanceof Element ? event.target : null;
  if (!target) return;

  if (!target.closest(".copy-page") || target.closest(".cp-menu a"))
    menu(false, false);

  let button = target.closest<HTMLElement>(
    "[data-theme-toggle], [data-menu], [data-toc], [data-copy], [data-copy-code], [data-copy-page], [data-copy-menu], [data-search]",
  );
  if (button?.matches("[data-theme-toggle]")) {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    return localStorage.setItem("theme", root.dataset.theme);
  }
  if (button?.matches("[data-menu]")) return toggle("nav-open", button);
  if (button?.matches("[data-toc]")) return toggle("toc-open", button);
  if (button?.matches("[data-search]")) return search.open();
  if (button?.dataset.copyPage) return copyPage(button.dataset.copyPage);
  if (button?.matches("[data-copy-menu]"))
    return menu(button.getAttribute("aria-expanded") !== "true");
  if (button?.dataset.copy !== undefined && button.dataset.copy !== "") {
    navigator.clipboard?.writeText(button.dataset.copy);
    let card = button.closest<HTMLElement>(".term");
    return card ? wave(card, button) : done(button);
  }
  if (button?.matches("[data-copy-code]")) {
    navigator.clipboard?.writeText(
      button.closest(".code")?.querySelector("pre")?.textContent ?? "",
    );
    return done(button, "Copied");
  }

  if (target.closest(".toc a, .side a")) {
    document.body.classList.remove("nav-open", "toc-open");
    for (let pill of document.querySelectorAll(".subbar [aria-expanded]"))
      pill.setAttribute("aria-expanded", "false");
  }
});

document.addEventListener("keydown", (event) => {
  if (search.key(event, navigate)) return;
  if (event.key === "Escape") {
    document.body.classList.remove("nav-open", "toc-open");
    menu(false, !!document.activeElement?.closest(".cp-menu"));
  }
  let items = [
    ...document.querySelectorAll<HTMLElement>(
      ".cp-menu:not([hidden]) [role=menuitem]",
    ),
  ];
  let at = items.findIndex((item) => item === document.activeElement);
  if (at !== -1 && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
    event.preventDefault();
    items[
      (at + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length
    ].focus();
  }
});

let queued = false;
addEventListener(
  "scroll",
  () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      spy();
    });
  },
  { passive: true },
);
addEventListener("resize", spy);

on("bongo:replaced", current);
on("bongo:navigated", () => {
  mount();
  spy();
});

search.listen();
mount();
spy();
