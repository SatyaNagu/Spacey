// Whether this PC draws without a graphics card: Windows' basic display driver, a virtual machine,
// Remote Desktop, or a driver the browser engine will not use.
//
// Spacey looks exactly the same either way. Only the way the results reveal is drawn changes, to
// whichever that PC does fastest: a graphics card turns layers almost for free, while drawing in
// software it is cheaper to repaint the sweep's edge than to turn full-size layers.

let soft: boolean | null = null;

export function softwareGraphics(): boolean {
  if (soft !== null) return soft;
  try {
    const canvas = document.createElement("canvas");
    // With failIfMajorPerformanceCaveat, a PC that could only draw WebGL in software gets nothing back.
    const gl = canvas.getContext("webgl", { failIfMajorPerformanceCaveat: true }) as WebGLRenderingContext | null;
    if (!gl) {
      soft = true;
    } else {
      const info = gl.getExtension("WEBGL_debug_renderer_info");
      const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      soft = /swiftshader|basic render|llvmpipe|softpipe|software/i.test(name);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch {
    soft = false;
  }
  return soft;
}

/** Checks once, while the app is idle after it opens, so the check never lands on a moment that moves. */
export function checkGraphicsSoon(): void {
  const run = () => {
    if (softwareGraphics()) document.documentElement.dataset.soft = "1";
  };
  if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 1500);
}
