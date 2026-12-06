import * as decode from "./fx/decode";
import * as horizon from "./fx/horizon";
import * as pulse from "./fx/pulse";

/**
 * The home hero: the horizon behind it, and the demo card whose Release button
 * sends a wave, decodes the real output in, and lifts the horizon. The first
 * release plays once on its own, so the page shows what bump does.
 *
 * @example
 *   let hero = mount(canvas);
 *   hero.dispose();
 */
export function mount(canvas: HTMLCanvasElement): { dispose(): void } {
  let section = canvas.closest(".hero");
  let actions = section?.querySelector(".actions");
  let card = section?.querySelector<HTMLElement>("[data-demo]");
  let sky = horizon.hero(
    canvas,
    () => actions?.getBoundingClientRect().bottom ?? 0,
  );
  if (!card) return sky;

  let out = card.querySelector<HTMLElement>("[data-out]");
  let button = card.querySelector<HTMLButtonElement>("[data-release]");
  let status = card.querySelector<HTMLElement>("[data-status]");
  let template = card.querySelector<HTMLTemplateElement>(
    "template[data-released]",
  );
  if (!out || !button || !status || !template) return sky;

  let dry = out.innerHTML,
    released = false;
  let set = (done: boolean) => {
    released = done;
    out.innerHTML = done ? template.innerHTML : dry;
    status.textContent = done
      ? "1 commit · 2 tags · 3 files written"
      : "2 releases · 2 range edits · 0 files written";
    button.textContent = done ? "✓ Released" : "Release";
    button.classList.toggle("done", done);
  };
  let wave = pulse.pulse(card, {
    hue: 80,
    span: -190,
    press: "--release",
    split: [".l"],
    onSwap() {
      set(true);
      decode.decode(out);
      sky.rise();
    },
  });
  let click = () => {
    if (released) set(false);
    wave.fire(button);
  };
  button.addEventListener("click", click);
  let timer = setTimeout(click, 900);

  return {
    dispose() {
      clearTimeout(timer);
      button.removeEventListener("click", click);
      wave.dispose();
      sky.dispose();
    },
  };
}
