import * as fx from "./field";

import type { Field } from "./field";

/**
 * A curved band of light, like the limb of a planet, with a thin bright rim.
 * `u_p` is the lift, the center y, the radius, and the width of the arc.
 * `u_q.x`, when above 0, is the y above which nothing is drawn.
 */
const GLSL = `
float arc(vec2 p, vec2 c, float r, float w) { float d = length(p - c) - r; return exp(-(d * d) / (2.0 * w * w)); }
float light(vec2 uv, float aspect, float t) {
	vec2 q = vec2((uv.x - 0.5) * aspect + 0.5, uv.y + u_p.x);
	float h = arc(q, vec2(0.5 + 0.02 * sin(t * 0.2), u_p.y), u_p.z, u_p.w);
	float rim = arc(q, vec2(0.5, u_p.y), u_p.z, 0.03);
	float calm = u_q.x > 0.0 ? smoothstep(u_q.x, u_q.x + 0.1, uv.y) : 1.0;
	return pow(clamp(h * 0.85 + rim * 0.35, 0.0, 1.0), 1.35) * calm;
}`;

const INKS = ["--ground", "--spot-1", "--spot-2", "--spot-3", "--spot-4"];

export type Horizon = Field & {
  /**
   * Lift the horizon one step, and ease it there. After four steps, it sinks
   * back.
   */
  rise(): void;
};

/**
 * The home hero's horizon: it keeps the text above `calm` free of light, and
 * rises one step per release.
 *
 * @example
 *   let h = hero(canvas, () => text.getBoundingClientRect().bottom);
 */
export function hero(canvas: HTMLCanvasElement, calm: () => number): Horizon {
  let level = 0,
    from = 0,
    to = 0,
    since = -Infinity;
  let lift = () => {
    let k = Math.min(1, (performance.now() - since) / 1400);
    return from + (to - from) * (1 - Math.pow(1 - k, 3));
  };
  let host = canvas.parentElement;
  let field = fx.field(canvas, {
    glsl: GLSL,
    inks: INKS,
    flow: 0.35,
    params: () => [lift(), 2.2, 1.42, 0.13],
    extra: () => {
      let box = host?.getBoundingClientRect();
      return [box?.height ? (calm() - box.top + 8) / box.height : 0, 0, 0, 0];
    },
  });
  return {
    ...field,
    rise() {
      from = lift();
      level = (level + 1) % 5;
      to = level * 0.05;
      since = performance.now();
      field.boost(1600);
    },
  };
}

/**
 * The flat, wide arc of light under the header of each docs page.
 *
 * @example
 *   band(canvas);
 */
export function band(canvas: HTMLCanvasElement): Field {
  return fx.field(canvas, {
    glsl: GLSL,
    inks: INKS,
    params: () => [0, 7.2, 6.55, 0.22],
  });
}
