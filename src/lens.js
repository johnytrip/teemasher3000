// The lens, for the room: a little depth of field and an old screen's
// colour fringing.
//
// Depth of field: what lies behind the character goes soft, more the
// further back it is, so the character stands out from the room the way a
// camera with an open lens would show it. Only behind the focus: nothing in
// front of the character is blurred.
//
// Fringing: red and blue drift apart towards the edges of the screen (a
// pixel or two), as on a CRT whose beams don't quite meet. The flat parts
// of the CRT look (scanlines, the bezel) are CSS over the whole page.
//
// The scene is drawn into a buffer with its depth (linear colour,
// multisampled: the screen itself is not), then one full-screen pass
// gathers a disc of samples around each pixel, as wide as that pixel's
// blur. A sample's weight is its own blur, so the sharp character never
// smears into the room behind it. Pixels in focus skip the gathering. Tone
// mapping and the sRGB output happen in that pass, as the renderer would
// do on the screen.
//
// Every frame goes through here, the plain green too (while a scene
// loads). For a slow phone (or the plain green, with nothing behind him to
// blur) the pass can skip the blur (setQuality).
import * as THREE from 'three';

const TAPS = 16;
// Blur, in CSS pixels, of what is far behind the focus (scaled by the pixel
// ratio), and how fast it grows with distance (a fraction of the distance).
const MAX_RADIUS = 7;
const GAIN = 3;
const FRINGE = 1.2;     // CSS pixels of colour split at the screen's corners

export function createLens(renderer) {
  // High range where the phone can draw it (bulbs brighter than white
  // stay bright through the blur); plain 8 bits where it can't.
  const ext = renderer.extensions;
  const hdr = ext.has('EXT_color_buffer_half_float') || ext.has('EXT_color_buffer_float');
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(1, 1),
  });

  // A spiral of points in the unit disc (Vogel's), evenly spread.
  const taps = [];
  for (let i = 0; i < TAPS; i++) {
    const r = Math.sqrt((i + 0.5) / TAPS), a = i * 2.39996;
    taps.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }

  const material = (blur) => new THREE.ShaderMaterial({
    defines: blur ? { TAPS, BLUR: 1 } : { TAPS },
    uniforms: {
      tColor: { value: target.texture },
      tDepth: { value: target.depthTexture },
      taps: { value: taps },
      px: { value: new THREE.Vector2() },     // one pixel, in uv
      radius: { value: 1 },                   // the widest blur, in pixels
      near: { value: 0.1 },
      far: { value: 50 },
      focus: { value: 5 },                    // metres from the camera
      gain: { value: GAIN },
      fringe: { value: 1 },                   // the colour split at the corners, in pixels
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      #include <packing>
      uniform sampler2D tColor, tDepth;
      uniform vec2 taps[TAPS];
      uniform vec2 px;
      uniform float radius, near, far, focus, gain, fringe;
      varying vec2 vUv;
      // 0 (in focus or in front) .. 1 (far behind).
      float blurAt(vec2 uv) {
        float z = -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, near, far);
        return clamp((z - focus) / z * gain, 0.0, 1.0);
      }
      void main() {
        vec4 c = texture2D(tColor, vUv);
        // the beams drift apart towards the edges
        vec2 off = (vUv - 0.5) * 2.0;
        off *= dot(off, off) * 0.5 * fringe * px;
        c.r = texture2D(tColor, vUv + off).r;
        c.b = texture2D(tColor, vUv - off).b;
        #ifdef BLUR
        float b = blurAt(vUv);
        if (b > 0.02) {
          // the disc turns from pixel to pixel, so the few taps don't band;
          // interleaved gradient noise spreads the turns evenly, which reads
          // as a smooth blur where random turns would look grainy
          float t = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
          mat2 turn = mat2(cos(t), sin(t), -sin(t), cos(t));
          vec3 sum = c.rgb * b;
          float weight = b;
          for (int i = 0; i < TAPS; i++) {
            vec2 uv = vUv + turn * taps[i] * px * (b * radius);
            float w = blurAt(uv);
            sum += texture2D(tColor, uv).rgb * w;
            weight += w;
          }
          c.rgb = sum / weight;
        }
        #endif
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  // One triangle that covers the screen.
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const sharp = material(false), soft = material(true);
  const quad = new THREE.Mesh(geometry, soft);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCamera = new THREE.Camera();

  const size = new THREE.Vector2();
  let blurOn = true;
  return {
    // blur: the depth of field; samples: the buffer's multisampling (0-4).
    setQuality({ blur, samples }) {
      blurOn = blur;
      if (samples !== target.samples) { target.samples = samples; target.dispose(); }
    },
    // Draws the scene, fringed, and (blur) soft behind `focus` metres.
    render(scene, camera, focus, blur = true) {
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      quad.material = blur && blurOn ? soft : sharp;
      const u = quad.material.uniforms;
      u.px.value.set(1 / size.x, 1 / size.y);
      u.radius.value = MAX_RADIUS * renderer.getPixelRatio();
      u.fringe.value = FRINGE * renderer.getPixelRatio();
      u.near.value = camera.near;
      u.far.value = camera.far;
      u.focus.value = focus;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(quadScene, quadCamera);
    },
  };
}
