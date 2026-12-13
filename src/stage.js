// The lobby: renderer, camera, light and a floor that only shows shadow.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Where the character sits on screen, as fractions of the height from the
// top. The bottom ~30 % stays free for the thumb-zone controls of step 2.
export const FRAME = { head: 0.08, feet: 0.70 };

export function createStage(host) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c0cc, 0.9));

  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(-1.6, 4.2, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -0.6, near: 1, far: 10 });
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xdfe9ff, 1.4);
  rim.position.set(2.2, 2.6, -3);
  scene.add(rim);

  // Floor: invisible except for the cast shadow and a soft contact blob.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShadowMaterial({ opacity: 0.13 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const blob = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false }),
  );
  blob.rotation.x = -Math.PI / 2;
  blob.position.y = 0.002;
  blob.renderOrder = -1;
  scene.add(blob);

  let height = 1.8;
  function frame() {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;

    // Distance so the character's height spans head→feet of the screen.
    const span = FRAME.feet - FRAME.head;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let dist = height / (span * 2 * tan);
    // On narrow-and-tall or very wide screens keep the shoulders in view too.
    const minWidth = 1.1;                       // metres that must fit across
    dist = Math.max(dist, minWidth / (2 * tan * camera.aspect));
    const visible = 2 * dist * tan;
    const mid = (FRAME.head + FRAME.feet) / 2;
    const lookY = height / 2 - (0.5 - mid) * visible;

    camera.position.set(0, lookY + 0.22, dist);
    camera.lookAt(0, lookY, 0);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', frame);
  frame();

  return {
    renderer, scene, camera,
    setCharacterHeight(h) { height = h; frame(); },
  };
}

function blobTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(18,21,28,.32)');
  r.addColorStop(0.45, 'rgba(18,21,28,.12)');
  r.addColorStop(1, 'rgba(18,21,28,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
