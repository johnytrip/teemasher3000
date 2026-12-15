// Loads the rigged character, scales it to 1.8 m with the feet on the floor,
// and starts its idle loop.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const HEIGHT = 1.8;

export async function loadCharacter(url, onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url, (e) => {
    if (e.lengthComputable) onProgress?.(e.loaded / e.total);
  });

  const root = new THREE.Group();          // spins; the model inside stays put
  const model = gltf.scene;
  root.add(model);

  // The skinned mesh the print goes on: the tee, its own mesh (else the
  // first skinned mesh, for a model that paints the shirt on the body).
  let body = null, first = null;
  model.traverse((o) => {
    if (o.isSkinnedMesh) {
      first ??= o;
      if (!body && /^tee/i.test(o.name)) body = o;
    }
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = false;             // skinned bounds lag the animation
    }
  });

  body ??= first;

  const mixer = new THREE.AnimationMixer(model);
  const idle = gltf.animations.find((a) => /idle/i.test(a.name)) || gltf.animations[0];
  if (idle) mixer.clipAction(idle).play();
  mixer.update(0);                         // measure the idle pose, not the bind pose

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  model.scale.setScalar(HEIGHT / size.y);
  model.updateMatrixWorld(true);
  box.setFromObject(model, true);
  const center = box.getCenter(new THREE.Vector3());
  model.position.set(-center.x, -box.min.y, -center.z);

  return { root, model, body, mixer };
}
