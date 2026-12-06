import * as gl from "./gl";

export type Field = {
  /**
   * Draw at 60 frames a second for `ms`, as while the light moves after an
   * action.
   */
  boost(ms: number): void;
  dispose(): void;
};

export type Options = {
  /**
   * GLSL that defines `float light(vec2 uv, float aspect, float t)`, from 0 to 1.
   * It can read `u_p` and `u_q`.
   */
  glsl: string;
  /**
   * The CSS custom properties of the ink ramp, darkest first. The first ink is
   * not drawn. At most five.
   */
  inks: string[];
  /** The cell size in CSS pixels. @default 2 */
  cell?: number;
  /** The frame rate of the drift. @default 30 */
  fps?: number;
  /** How fast the noise that bends the bands moves. @default 0.05 */
  flow?: number;
  /** Four values for `u_p`, read every frame. */
  params?: () => number[];
  /** Four values for `u_q`, read every frame. */
  extra?: () => number[];
};

const FRAG = (light: string) => `
uniform vec2 u_res; uniform float u_cell, u_t, u_flow, u_count; uniform vec4 u_p, u_q; uniform vec3 u_ink[5];
${light}
void main() {
	vec2 dev = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
	vec2 c = floor(dev / u_cell);
	vec2 uv = (c + 0.5) * u_cell / u_res;
	float v = light(uv, u_res.x / u_res.y, u_t);
	v += (vnoise(uv * 3.0 + vec2(u_t * u_flow, -u_t * u_flow * 0.5)) - 0.5) * 0.08 * min(1.0, v * 5.0);
	v = clamp(v, 0.0, 1.0);
	float s = v * (u_count - 1.0), lo = floor(s);
	float k = min(u_count - 1.0, lo + step(bayer8(c) + 0.5 / 64.0, s - lo));
	if (k < 0.5) { gl_FragColor = vec4(0.0); return; }
	vec3 col = u_ink[1];
	if (k > 1.5) col = u_ink[2];
	if (k > 2.5) col = u_ink[3];
	if (k > 3.5) col = u_ink[4];
	gl_FragColor = vec4(col, 1.0);
}`;

const NONE: Field = { boost() {}, dispose() {} };

/**
 * A dithered light field on `canvas`, sized to its parent: a few inks on an
 * ordered Bayer 8×8 grid that never moves, while the light drifts. Redraws on
 * resize, on a theme change, and on a new pixel ratio. Pauses off screen. Draws
 * one frame under reduced motion.
 *
 * @example
 *   let f = field(canvas, { glsl, inks: ['--ground', '--spot-1', '--spot-2'] });
 */
export function field(canvas: HTMLCanvasElement, opts: Options): Field {
  let {
    cell = 2,
    fps = 30,
    flow = 0.05,
    params = () => [0, 0, 0, 0],
    extra = () => [0, 0, 0, 0],
  } = opts;
  let p = gl.program(canvas, FRAG(opts.glsl));
  let host = canvas.parentElement;
  if (!p || !host) return NONE;
  let { gl: ctx, uniform } = p;
  let colors = new Float32Array(15),
    t = 0,
    fast = 0,
    raf = 0,
    last = 0,
    shown = false;

  let read = () =>
    opts.inks.forEach((name, i) => colors.set(gl.rgb(canvas, name), i * 3));

  let draw = () => {
    let box = host.getBoundingClientRect();
    if (!box.width || !box.height) return;
    let dpr = Math.min(2, devicePixelRatio || 1);
    let { W, H } = gl.fit(canvas, box.width, box.height, dpr);
    ctx.viewport(0, 0, W, H);
    ctx.uniform2f(uniform("u_res"), W, H);
    ctx.uniform1f(uniform("u_cell"), Math.max(1, Math.round(cell * dpr)));
    ctx.uniform1f(uniform("u_t"), t);
    ctx.uniform1f(uniform("u_flow"), flow);
    ctx.uniform1f(uniform("u_count"), opts.inks.length);
    ctx.uniform4fv(uniform("u_p"), params());
    ctx.uniform4fv(uniform("u_q"), extra());
    ctx.uniform3fv(uniform("u_ink[0]"), colors);
    ctx.clearColor(0, 0, 0, 0);
    ctx.clear(ctx.COLOR_BUFFER_BIT);
    ctx.drawArrays(ctx.TRIANGLES, 0, 3);
  };

  let tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    let rate = now < fast ? 60 : fps;
    if (last && now - last < 1000 / rate - 2) return;
    t += last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    draw();
  };

  let play = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (shown && !document.hidden && !gl.reduced())
      raf = requestAnimationFrame(tick);
  };

  let resized = new ResizeObserver(() => draw());
  let themed = new MutationObserver(() => {
    read();
    draw();
  });
  let seen = new IntersectionObserver(([entry]) => {
    shown = entry.isIntersecting;
    play();
  });
  let ratio = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
  resized.observe(host);
  themed.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  seen.observe(canvas);
  ratio.addEventListener("change", draw);
  document.addEventListener("visibilitychange", play);

  read();
  draw();

  return {
    boost(ms) {
      fast = performance.now() + ms;
    },
    dispose() {
      cancelAnimationFrame(raf);
      resized.disconnect();
      themed.disconnect();
      seen.disconnect();
      ratio.removeEventListener("change", draw);
      document.removeEventListener("visibilitychange", play);
      p.dispose();
    },
  };
}
