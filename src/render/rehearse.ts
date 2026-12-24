import { isWebGPU, renderer } from './stage';

/**
 * Drawing something for the first time builds its shaders, one after the other, in the process
 * that also puts every page and every animation on the screen: on a first visit nothing moves
 * for seconds, whatever thread the animation runs on. A rehearsal draws the same frame while
 * the shaders are only ordered. They are built side by side, out of the way, and whatever is
 * not ready is left out of the picture. It is drawn again until nothing is missing.
 *
 * WebGL finishes a shader only when something is first drawn with it, and cannot do that out
 * of the way. There the shaders that are ready make their debut a few at a time, and the
 * screen moves in between.
 */
type Order = { pipeline: object };
type Build = (object: Order, promises: Promise<unknown>[] | null) => void;
type Backend = {
  createRenderPipeline: Build; get(pipeline: object): { pipeline?: unknown };
  gl?: WebGL2RenderingContext; device: GPUDevice; context: GPUCanvasContext;
};

let missing: number | undefined;
/** False while a picture may have parts missing: what is drawn once and kept must be drawn again. */
export const settled = () => !missing;

// The system builds the shaders of all pages in one queue, and the page's own drawing waits in it too.
const AT_ONCE = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) / 2 | 0));
let running = 0;
const queue: (() => void)[] = [];
async function turn(work: () => Promise<unknown>, urgent: boolean) {
  if (running >= AT_ONCE) await new Promise<void>((go) => (urgent ? queue.unshift(go) : queue.push(go)));
  else running++;
  try { await work(); } finally {
    const next = queue.shift();
    if (next) next();
    else running--;
  }
}

// A page opened in a background tab gets no frames, and loads all the same.
export const frame = () => new Promise((done) => (document.hidden ? setTimeout(done, 16) : requestAnimationFrame(done)));
/** Waits until the graphics process has done all it was sent. */
async function caught(gl: WebGL2RenderingContext) {
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
  gl.flush();
  do await frame(); while (!gl.isContextLost() && gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED);
  gl.deleteSync(fence);
}

/**
 * `step` hears of real work: a share between 0 and 1. An urgent one goes before the shaders already waiting.
 * `cue` is waited for before each drawing, by a rehearsal that must leave room for a living picture.
 */
export async function rehearse(draw: () => void, step?: (share: number) => void, urgent = false, cue?: () => Promise<unknown>) {
  const backend = renderer.backend as unknown as Backend;
  const gl = isWebGPU() ? undefined : backend.gl;
  const debuts: (() => void)[] = [];
  let done = 0, total = 0, first = 0, few = 2;
  const advance = () => step?.(++done / Math.max(total, first));
  try {
    // Far more passes than any scene needs: a loader must end even if a shader never settles.
    for (let pass = 0; pass < 400; pass++) {
      // Without a cue the first drawing is done by the time this returns: some rely on what it makes.
      if (cue) await cue();
      const batch: Promise<unknown>[] = [];
      const build = backend.createRenderPipeline;
      missing = debuts.length;
      backend.createRenderPipeline = (object, promises) => {
        if (promises) return build.call(backend, object, promises);
        const { pipeline } = object;
        missing!++;
        total += gl ? 2 : 1;
        batch.push(turn(async () => {
          const mine: Promise<unknown>[] = [];
          build.call(backend, object, mine);
          await Promise.all(mine);
          advance();
          if (!gl) return;
          const data = backend.get(pipeline), ready = data.pipeline;
          data.pipeline = undefined;
          debuts.push(() => { data.pipeline = ready; advance(); });
        }, urgent));
      };
      try {
        draw();
      } finally {
        backend.createRenderPipeline = build;
        missing = undefined;
      }
      if (!batch.length && !debuts.length) return;
      // The passes that follow always find some more.
      first ||= total * 1.3;
      if (gl) {
        const start = performance.now();
        await caught(gl);
        // About a tenth of a second at a time.
        const spent = performance.now() - start;
        few = spent > 140 ? Math.max(1, few >> 1) : spent < 60 ? Math.min(16, few * 2) : few;
      }
      await Promise.all(batch);
      for (const debut of debuts.splice(0, few)) debut();
    }
  } finally {
    // Broken off, it holds nothing back from whoever needs the same shaders.
    for (const debut of debuts) debut();
  }
}

/**
 * A rehearsal behind the curtain: what is meant for the canvas lands on a spare surface, and the picture on the
 * screen stands until the next one is whole. Only the surface is changed, under the renderer's feet: told of
 * another target, it would build the lens and all that follows it again.
 */
export async function offstage(draw: () => void, cue?: () => Promise<unknown>) {
  const { gl, device, context } = renderer.backend as unknown as Backend;
  if (gl) {
    const spare = gl.createFramebuffer(), dot = gl.createRenderbuffer(), at = gl.FRAMEBUFFER;
    const bound = () => gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null, was = bound();
    gl.bindFramebuffer(at, spare);
    gl.bindRenderbuffer(gl.RENDERBUFFER, dot);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, 1, 1);
    gl.framebufferRenderbuffer(at, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, dot);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.bindFramebuffer(at, was);
    const bind = gl.bindFramebuffer;
    try {
      await rehearse(() => {
        gl.bindFramebuffer = (target, buffer) => bind.call(gl, target, buffer ?? spare);
        // The renderer does not ask again for what it knows to be bound.
        if (!bound()) bind.call(gl, at, spare);
        try { draw(); } finally {
          gl.bindFramebuffer = bind;
          if (bound() === spare) gl.bindFramebuffer(at, null);
        }
      }, undefined, false, cue);
    } finally {
      gl.deleteFramebuffer(spare);
      gl.deleteRenderbuffer(dot);
    }
    return;
  }
  // GPUTextureUsage, whose values the DOM types leave out.
  const RENDER_ATTACHMENT = 0x10;
  let spare: GPUTexture | undefined;
  const surface = () => {
    const { width, height } = renderer.domElement;
    if (spare?.width !== width || spare.height !== height) {
      spare?.destroy();
      spare = device.createTexture({ size: [width, height], format: navigator.gpu.getPreferredCanvasFormat(), usage: RENDER_ATTACHMENT });
    }
    return spare;
  };
  const real = context.getCurrentTexture;
  try {
    await rehearse(() => {
      context.getCurrentTexture = surface;
      try { draw(); } finally { context.getCurrentTexture = real; }
    }, undefined, false, cue);
  } finally { spare?.destroy(); }
}
