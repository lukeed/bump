/**
 * GLSL helpers that every effect shader shares: ordered dither thresholds,
 * value noise, OKLCH to sRGB, and a rounded box.
 */
export const LIB = `
precision highp float;
float bayer2(vec2 a) { a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float bayer8(vec2 a) { return bayer4(0.5 * a) * 0.25 + bayer2(a); }
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
	vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
	float a = hash21(i), b = hash21(i + vec2(1, 0)), c = hash21(i + vec2(0, 1)), d = hash21(i + vec2(1, 1));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
vec3 oklch(float L, float C, float h) {
	float a = C * cos(radians(h)), b = C * sin(radians(h));
	float l = L + 0.3963377774 * a + 0.2158037573 * b;
	float m = L - 0.1055613458 * a - 0.0638541728 * b;
	float s = L - 0.0894841775 * a - 1.2914855480 * b;
	l = l * l * l; m = m * m * m; s = s * s * s;
	vec3 lin = clamp(vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0.0, 1.0);
	return mix(lin * 12.92, 1.055 * pow(lin, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lin));
}
float roundedBox(vec2 p, vec2 size, float r) {
	vec2 q = abs(p - size * 0.5) - (size * 0.5 - r);
	return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
`;

export type Program = {
  gl: WebGLRenderingContext;
  uniform(name: string): WebGLUniformLocation | null;
  dispose(): void;
};

/**
 * A WebGL program that draws `frag` over the whole canvas, or undefined when
 * WebGL is not available.
 *
 * @example
 *   let p = program(canvas, "void main() { gl_FragColor = vec4(1.0); }");
 */
export function program(
  canvas: HTMLCanvasElement,
  frag: string,
): Program | undefined {
  let gl = canvas.getContext("webgl", {
    premultipliedAlpha: true,
    antialias: false,
    alpha: true,
  });
  if (!gl) return;
  let compile = (type: number, src: string) => {
    let shader = gl.createShader(type);
    if (!shader) throw new Error("Cannot create a shader");
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? "Cannot compile a shader");
    return shader;
  };
  let prog = gl.createProgram();
  gl.attachShader(
    prog,
    compile(
      gl.VERTEX_SHADER,
      "attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }",
    ),
  );
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, LIB + frag));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(prog) ?? "Cannot link a program");
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  let at = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  let cache = new Map<string, WebGLUniformLocation | null>();
  return {
    gl,
    uniform(name) {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name));
      return cache.get(name) ?? null;
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}

let probe: CanvasRenderingContext2D | null | undefined;

/**
 * The sRGB color of a CSS custom property (or any CSS color), as three channels
 * from 0 to 1.
 *
 * @example
 *   rgb(document.body, "--spot-2"); //=> [0.66, 0.31, 0.58]
 */
export function rgb(el: Element, name: string): [number, number, number] {
  let value = name.startsWith("--")
    ? getComputedStyle(el).getPropertyValue(name).trim()
    : name;
  probe ??= Object.assign(document.createElement("canvas"), {
    width: 1,
    height: 1,
  }).getContext("2d", { willReadFrequently: true });
  if (!probe) return [0, 0, 0];
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = "#000";
  probe.fillStyle = value || "#000";
  probe.fillRect(0, 0, 1, 1);
  let [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/**
 * Whether the visitor asked for less motion.
 *
 * @example
 *   if (reduced()) return;
 */
export function reduced(): boolean {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Size `canvas` to `width` × `height` CSS pixels at `dpr`, in whole device
 * pixels.
 *
 * @example
 *   let { W, H } = fit(canvas, 640, 360, 2);
 */
export function fit(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  dpr: number,
): { W: number; H: number } {
  let W = Math.round(width * dpr),
    H = Math.round(height * dpr);
  if (canvas.width !== W || canvas.height !== H) {
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
  }
  return { W, H };
}
