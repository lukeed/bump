import * as gl from "./gl";

export type Pulse = {
  /** Send a wave out from the center of `origin`. */
  fire(origin: HTMLElement): void;
  dispose(): void;
};

export type Options = {
  /** The OKLCH hue at the front of the wave. */
  hue: number;
  /** How far the hue walks from the front to the trailing edge, in degrees. */
  span: number;
  /** A CSS custom property for the pressed control's checkerboard. */
  press: string;
  /** Selectors of text lines that get an RGB split while the band covers them. */
  split?: string[];
  /**
   * Called while the densest band covers the card: the moment to show the new
   * state.
   */
  onSwap?: () => void;
  /** Called after the wave has left the card. */
  onDone?: () => void;
};

const FRAG = `
uniform vec2 u_size, u_origin; uniform vec4 u_btn; uniform vec3 u_press;
uniform float u_dpr, u_pitch, u_lit, u_t, u_R, u_radius, u_launch, u_travel, u_hue, u_span;
void main() {
	vec2 dev = vec2(gl_FragCoord.x, u_size.y * u_dpr - gl_FragCoord.y);
	vec2 cell = floor(dev / u_pitch);
	vec2 inCell = dev - cell * u_pitch;
	if (inCell.x >= u_lit || inCell.y >= u_lit) discard;
	vec2 p = (cell * u_pitch + u_pitch * 0.5) / u_dpr;
	if (roundedBox(p, u_size, u_radius) > 0.0) discard;
	if (u_t < u_launch && p.x > u_btn.x && p.x < u_btn.x + u_btn.z && p.y > u_btn.y && p.y < u_btn.y + u_btn.w) {
		if (mod(cell.x + cell.y, 2.0) > 0.5) discard;
		gl_FragColor = vec4(u_press, 1.0);
		return;
	}
	float r = distance(p, u_origin), v = 0.0, b = 0.0;
	float k = u_travel > 0.0 ? clamp((u_t - u_launch) / u_travel, 0.0, 1.0) : 1.0;
	float front = u_R * (1.0 - pow(1.0 - k, 1.6));
	float tail = max(0.0, (u_t - u_launch) * 0.48);
	if (u_travel > 0.0 && u_t > u_launch && r <= front + 12.0 && r >= tail) {
		b = (front - r) / max(1.0, front - tail);
		v = b < 0.0 ? 0.35 * (1.0 + b * 4.0) : 1.0 - 0.85 * b;
	}
	if (u_travel > 0.0 && u_t <= u_launch && r < 28.0) v = max(v, 0.3 * (1.0 - r / 28.0) * (u_t / u_launch));
	if (v <= bayer4(cell) + 0.5 / 16.0) discard;
	float L = b < 0.08 ? 0.92 : 0.82 - 0.18 * b;
	gl_FragColor = vec4(oklch(L, b < 0.08 ? 0.06 : 0.17, u_hue + u_span * clamp(b, 0.0, 1.0)), 1.0);
}`;

type Line = { el: HTMLElement; x: number; y: number; px: number };

/**
 * A wave of dithered spectral light that leaves a pressed control, rolls across
 * `card`, and hollows out behind itself. Under reduced motion, the control
 * flashes its checkerboard and the state swaps.
 *
 * @example
 *   let wave = pulse(card, { hue: 80, span: -190, press: '--release', onSwap: () => show() }); wave.fire(button);
 */
export function pulse(card: HTMLElement, opts: Options): Pulse {
  let canvas = document.createElement("canvas");
  canvas.className = "fx-pulse";
  canvas.setAttribute("aria-hidden", "true");
  card.prepend(canvas);
  let p = gl.program(canvas, FRAG);
  let raf = 0;

  let fire = (origin: HTMLElement) => {
    cancelAnimationFrame(raf);
    if (!p) {
      opts.onSwap?.();
      opts.onDone?.();
      return;
    }
    let { gl: ctx, uniform } = p;
    let dpr = Math.min(2, Math.round(devicePixelRatio || 1));
    let w = card.clientWidth,
      h = card.clientHeight;
    gl.fit(canvas, w, h, dpr);
    let box = card.getBoundingClientRect(),
      o = origin.getBoundingClientRect();
    let ox = o.left + o.width / 2 - box.left,
      oy = o.top + o.height / 2 - box.top;
    let R = Math.max(
      Math.hypot(ox, oy),
      Math.hypot(w - ox, oy),
      Math.hypot(ox, h - oy),
      Math.hypot(w - ox, h - oy),
    );
    let calm = gl.reduced();
    let launch = calm ? 150 : 200,
      travel = calm ? 0 : Math.max(450, R / 0.84);
    let total = calm ? 150 : launch + Math.max(travel, (R + 12) / 0.48);
    let press = gl.rgb(origin, opts.press);
    let lines: Line[] = (opts.split ?? [])
      .flatMap((sel) => [...card.querySelectorAll<HTMLElement>(sel)])
      .map((el) => {
        let r = el.getBoundingClientRect();
        return {
          el,
          x: r.left + r.width / 2 - box.left,
          y: r.top + r.height / 2 - box.top,
          px: -1,
        };
      });

    ctx.viewport(0, 0, canvas.width, canvas.height);
    ctx.uniform2f(uniform("u_size"), w, h);
    ctx.uniform2f(uniform("u_origin"), ox, oy);
    ctx.uniform4f(
      uniform("u_btn"),
      o.left - box.left,
      o.top - box.top,
      o.width,
      o.height,
    );
    ctx.uniform3f(uniform("u_press"), press[0], press[1], press[2]);
    ctx.uniform1f(uniform("u_dpr"), dpr);
    ctx.uniform1f(uniform("u_pitch"), 4 * dpr);
    ctx.uniform1f(uniform("u_lit"), 3 * dpr);
    ctx.uniform1f(uniform("u_R"), R);
    ctx.uniform1f(
      uniform("u_radius"),
      parseFloat(getComputedStyle(card).borderTopLeftRadius) || 0,
    );
    ctx.uniform1f(uniform("u_launch"), launch);
    ctx.uniform1f(uniform("u_travel"), travel);
    ctx.uniform1f(uniform("u_hue"), opts.hue);
    ctx.uniform1f(uniform("u_span"), opts.span);

    origin.classList.add("is-pressed");
    let start = performance.now(),
      swapped = false;
    let frame = (now: number) => {
      let t = now - start;
      if (!swapped && t >= (calm ? 150 : 450)) {
        swapped = true;
        opts.onSwap?.();
      }
      if (t >= launch) origin.classList.remove("is-pressed");
      ctx.clearColor(0, 0, 0, 0);
      ctx.clear(ctx.COLOR_BUFFER_BIT);
      if (t < total) {
        ctx.uniform1f(uniform("u_t"), t);
        ctx.drawArrays(ctx.TRIANGLES, 0, 3);
      }
      let k = travel ? Math.min(1, Math.max(0, (t - launch) / travel)) : 1;
      let front = R * (1 - Math.pow(1 - k, 1.6)),
        tail = Math.max(0, (t - launch) * 0.48);
      for (let line of lines) {
        let r = Math.hypot(line.x - ox, line.y - oy);
        let on = !calm && t > launch && t < total && r <= front && r >= tail;
        let px = on
          ? Math.round(
              (1 + 2 * (1 - (front - r) / Math.max(1, front - tail))) * 4,
            ) / 4
          : 0;
        if (px !== line.px) {
          line.px = px;
          line.el.style.setProperty("--split", px + "px");
        }
      }
      if (t < total) raf = requestAnimationFrame(frame);
      else opts.onDone?.();
    };
    raf = requestAnimationFrame(frame);
  };

  return {
    fire,
    dispose() {
      cancelAnimationFrame(raf);
      p?.dispose();
      canvas.remove();
    },
  };
}
