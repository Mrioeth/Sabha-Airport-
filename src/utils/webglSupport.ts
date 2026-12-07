export interface WebGLProbeResult {
  supported: boolean;
  isSoftwareGl: boolean;
  context: WebGL2RenderingContext | WebGLRenderingContext | null;
}

/**
 * Classifies a WebGL renderer string as software-rendered or disabled.
 */
export function isSoftwareOrDisabledRenderer(rendererString: string): {
  disabled: boolean;
  software: boolean;
} {
  const normalized = (rendererString || '').trim();
  if (/^disabled$/i.test(normalized)) {
    return { disabled: true, software: true };
  }
  const software = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(normalized);
  return { disabled: false, software };
}

/**
 * Safely acquires a single WebGL2/WebGL1 context directly on the provided canvas
 * BEFORE instantiating THREE.WebGLRenderer so Three.js never throws or logs console errors
 * in sandboxed or GPU-disabled environments.
 */
export function acquireWebGLContext(canvas: HTMLCanvasElement): WebGLProbeResult {
  try {
    const baseAttrs: WebGLContextAttributes = {
      alpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat: false,
    };

    const gl =
      (canvas.getContext('webgl2', baseAttrs) as WebGL2RenderingContext | null) ||
      (canvas.getContext('webgl', baseAttrs) as WebGLRenderingContext | null);

    if (!gl || gl.isContextLost()) {
      return { supported: false, isSoftwareGl: true, context: null };
    }

    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererParam = debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuString = String(gl.getParameter(rendererParam) ?? '');
    const { disabled, software } = isSoftwareOrDisabledRenderer(gpuString);

    if (disabled) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return { supported: false, isSoftwareGl: true, context: null };
    }

    return {
      supported: true,
      isSoftwareGl: software,
      context: gl,
    };
  } catch {
    return { supported: false, isSoftwareGl: true, context: null };
  }
}
