// Single-draw-call WebGL1 engine for the Stipple Playground.
// Supports base IDOT v1 drawing dots (a_drift.w = 0) + ephemeral FX particles (a_drift.w = 1).

import { loadFigureData, type FigureData } from "../stipple-figure";
import { FRAG_SRC, type StippleVariant, type VariantUniforms } from "./types";

export interface PlaygroundInstance {
  canvas: HTMLCanvasElement;
  error: string | null;
  resize(): void;
  render(t: number, dissolve: boolean): void;
  destroy(): void;
}

function compile(gl: WebGLRenderingContext, type: number, src: string): { shader: WebGLShader | null; log: string } {
  const shader = gl.createShader(type);
  if (!shader) return { shader: null, log: "createShader returned null" };
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || "Shader compile error";
    gl.deleteShader(shader);
    return { shader: null, log };
  }
  return { shader, log: "" };
}

export async function mountVariant(
  stage: HTMLElement,
  variant: StippleVariant,
): Promise<PlaygroundInstance> {
  const data: FigureData = await loadFigureData(variant.figure);
  const canvas = document.createElement("canvas");
  canvas.className = "pg-canvas";
  canvas.setAttribute("aria-hidden", "true");
  stage.append(canvas);

  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "default",
  };
  const gl =
    (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null) ||
    (canvas.getContext("experimental-webgl", attrs) as WebGLRenderingContext | null);

  if (!gl) {
    return {
      canvas,
      error: "WebGL unavailable",
      resize() {},
      render() {},
      destroy() { canvas.remove(); },
    };
  }

  const vsRes = compile(gl, gl.VERTEX_SHADER, variant.vertSrc);
  const fsRes = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vsRes.shader || !fsRes.shader) {
    if (vsRes.shader) gl.deleteShader(vsRes.shader);
    if (fsRes.shader) gl.deleteShader(fsRes.shader);
    return {
      canvas,
      error: `Shader error: ${vsRes.log || fsRes.log}`,
      resize() {},
      render() {},
      destroy() { canvas.remove(); },
    };
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vsRes.shader);
    gl.deleteShader(fsRes.shader);
    return {
      canvas,
      error: "createProgram failed",
      resize() {},
      render() {},
      destroy() { canvas.remove(); },
    };
  }
  gl.attachShader(program, vsRes.shader);
  gl.attachShader(program, fsRes.shader);
  gl.linkProgram(program);
  gl.deleteShader(vsRes.shader);
  gl.deleteShader(fsRes.shader);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || "Program link failed";
    gl.deleteProgram(program);
    return {
      canvas,
      error: `Link error: ${log}`,
      resize() {},
      render() {},
      destroy() { canvas.remove(); },
    };
  }

  // Merge base drawing dots (a_drift.w = 0) + optional ephemeral FX particles (a_drift.w = 1)
  const fxCount = Math.max(0, Math.min(variant.fxCount || 0, 3600));
  const totalCount = data.count + fxCount;
  let combined: Float32Array;
  if (fxCount > 0 && variant.buildFxVertices) {
    const fxVerts = variant.buildFxVertices(fxCount);
    combined = new Float32Array(totalCount * 16);
    combined.set(data.vertices, 0);
    const fxLen = Math.min(fxVerts.length, fxCount * 16);
    combined.set(fxVerts.subarray(0, fxLen), data.count * 16);
    // Guarantee every FX vertex has a_drift.w = 1.0
    for (let i = 0; i < fxCount; i++) {
      combined[(data.count + i) * 16 + 15] = 1.0;
    }
  } else {
    combined = data.vertices;
  }

  const vbo = gl.createBuffer();
  if (!vbo) {
    gl.deleteProgram(program);
    return {
      canvas,
      error: "createBuffer failed",
      resize() {},
      render() {},
      destroy() { canvas.remove(); },
    };
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, combined, gl.STATIC_DRAW);

  const stride = 16 * 4;
  for (const [name, offset] of [
    ["a_posSize", 0],
    ["a_rigA", 16],
    ["a_rigB", 32],
    ["a_drift", 48],
  ] as [string, number][]) {
    const loc = gl.getAttribLocation(program, name);
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, offset);
    }
  }

  const uTime = gl.getUniformLocation(program, "u_time");
  const uSlots: VariantUniforms = {
    uP0: gl.getUniformLocation(program, "u_p0"),
    uP1: gl.getUniformLocation(program, "u_p1"),
    uP2: gl.getUniformLocation(program, "u_p2"),
    uP3: gl.getUniformLocation(program, "u_p3"),
  };
  const uPxScale = gl.getUniformLocation(program, "u_pxScale");
  const uMaxPointSize = gl.getUniformLocation(program, "u_maxPointSize");
  const uSrcSize = gl.getUniformLocation(program, "u_srcSize");

  const ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
  const maxPointSize = ptRange && ptRange.length >= 2 ? Math.min(ptRange[1], 64) : 32;

  gl.uniform1f(uMaxPointSize, maxPointSize);
  gl.uniform2f(uSrcSize, data.width, data.height);
  gl.clearColor(1, 1, 1, 1);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  let backingW = 0;
  let backingH = 0;

  function resize() {
    if (gl.isContextLost()) return;
    const rect = stage.getBoundingClientRect();
    const cssW = Math.max(rect.width, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const nextW = Math.max(2, Math.min(Math.round(cssW * dpr), data.width));
    const nextH = Math.max(3, Math.min(Math.round((nextW * data.height) / data.width), data.height));
    if (nextW !== backingW || nextH !== backingH) {
      backingW = nextW;
      backingH = nextH;
      canvas.width = nextW;
      canvas.height = nextH;
      gl.viewport(0, 0, nextW, nextH);
    }
  }

  function render(t: number, dissolve: boolean) {
    if (gl.isContextLost()) return;
    if (!backingW) resize();
    if (!backingW) return;

    const clamped = Math.max(0, Math.min(t, variant.duration));
    if (dissolve && clamped >= variant.dissolveStart) {
      const u = Math.min(1, (clamped - variant.dissolveStart) / 0.25);
      const op = 1 - (0.5 - 0.5 * Math.cos(Math.PI * u));
      canvas.style.opacity = String(op);
      canvas.style.visibility = op <= 0.002 ? "hidden" : "visible";
      if (op <= 0.002) return;
    } else {
      canvas.style.opacity = "1";
      canvas.style.visibility = "visible";
    }

    gl.useProgram(program);
    gl.uniform1f(uTime, clamped);
    variant.uploadUniforms(gl, uSlots, clamped);
    gl.uniform1f(uPxScale, backingW / data.width);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, totalCount);
  }

  function destroy() {
    if (!gl.isContextLost()) {
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    canvas.remove();
  }

  resize();
  return { canvas, error: null, resize, render, destroy };
}
