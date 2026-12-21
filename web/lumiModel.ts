// Procedural 3D rigged character for Lumi: glossy pearl-white visor-bot with dark indigo glass visor,
// glowing lavender-white happy eyes (^ ^), neck collar halo, and full Mixamo-compatible Bone hierarchy.
import * as THREE from 'three';

export interface LumiFaceCtrl {
  update(opts: { blink: number; talk: number; state: string; now: number }): void;
}

export function createLumiCharacter(): { root: THREE.Group; faceCtrl: LumiFaceCtrl } {
  const root = new THREE.Group();
  root.name = 'LumiRoot';

  // Materials: glossy white ceramic shell, deep indigo glass visor, glowing neon lavender-white accents
  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f7fc,
    roughness: 0.14,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const visorMat = new THREE.MeshPhysicalMaterial({
    color: 0x130e26,
    roughness: 0.05,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    emissive: new THREE.Color(0x231654),
    emissiveIntensity: 0.55,
  });

  const glowMat = new THREE.MeshBasicMaterial({
    color: 0xd8c8ff,
  });

  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x9b87ff,
    transparent: true,
    opacity: 0.85,
  });

  // Mixamo-compatible bone hierarchy so BoneMap, Poser, and MASCOT_ANIMS work out of the box
  const hips = new THREE.Bone(); hips.name = 'mixamorigHips'; hips.position.set(0, 0.42, 0);
  const spine = new THREE.Bone(); spine.name = 'mixamorigSpine'; spine.position.set(0, 0.14, 0);
  const spine1 = new THREE.Bone(); spine1.name = 'mixamorigSpine1'; spine1.position.set(0, 0.14, 0);
  const spine2 = new THREE.Bone(); spine2.name = 'mixamorigSpine2'; spine2.position.set(0, 0.14, 0);
  const neck = new THREE.Bone(); neck.name = 'mixamorigNeck'; neck.position.set(0, 0.12, 0);
  const head = new THREE.Bone(); head.name = 'mixamorigHead'; head.position.set(0, 0.10, 0);

  hips.add(spine); spine.add(spine1); spine1.add(spine2); spine2.add(neck); neck.add(head);

  // Arms
  const lShoulder = new THREE.Bone(); lShoulder.name = 'mixamorigLeftShoulder'; lShoulder.position.set(0.18, 0.08, 0);
  const lArm = new THREE.Bone(); lArm.name = 'mixamorigLeftArm'; lArm.position.set(0.10, -0.02, 0);
  const lFore = new THREE.Bone(); lFore.name = 'mixamorigLeftForeArm'; lFore.position.set(0.12, -0.10, 0);
  spine2.add(lShoulder); lShoulder.add(lArm); lArm.add(lFore);

  const rShoulder = new THREE.Bone(); rShoulder.name = 'mixamorigRightShoulder'; rShoulder.position.set(-0.18, 0.08, 0);
  const rArm = new THREE.Bone(); rArm.name = 'mixamorigRightArm'; rArm.position.set(-0.10, -0.02, 0);
  const rFore = new THREE.Bone(); rFore.name = 'mixamorigRightForeArm'; rFore.position.set(-0.12, -0.10, 0);
  spine2.add(rShoulder); rShoulder.add(rArm); rArm.add(rFore);

  // Legs & Feet
  const lUpLeg = new THREE.Bone(); lUpLeg.name = 'mixamorigLeftUpLeg'; lUpLeg.position.set(0.12, -0.08, 0);
  const lLeg = new THREE.Bone(); lLeg.name = 'mixamorigLeftLeg'; lLeg.position.set(0, -0.16, 0);
  const lFoot = new THREE.Bone(); lFoot.name = 'mixamorigLeftFoot'; lFoot.position.set(0, -0.12, 0.04);
  hips.add(lUpLeg); lUpLeg.add(lLeg); lLeg.add(lFoot);

  const rUpLeg = new THREE.Bone(); rUpLeg.name = 'mixamorigRightUpLeg'; rUpLeg.position.set(-0.12, -0.08, 0);
  const rLeg = new THREE.Bone(); rLeg.name = 'mixamorigRightLeg'; rLeg.position.set(0, -0.16, 0);
  const rFoot = new THREE.Bone(); rFoot.name = 'mixamorigRightFoot'; rFoot.position.set(0, -0.12, 0.04);
  hips.add(rUpLeg); rUpLeg.add(rLeg); rLeg.add(rFoot);

  root.add(hips);

  // Body mesh attached to spine
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.22, 16, 32), shellMat);
  torso.position.set(0, 0.14, 0);
  torso.scale.set(1.02, 1.0, 0.92);
  hips.add(torso);

  // Glowing neck collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.015, 16, 48), rimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.04, 0);
  neck.add(collar);

  // Left & Right cute capsule arms
  const makeArm = (side: 1 | -1) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.20, 12, 24), shellMat);
    m.position.set(side * 0.06, -0.11, 0);
    m.rotation.z = side * 0.22;
    g.add(m);
    return g;
  };
  lArm.add(makeArm(1));
  rArm.add(makeArm(-1));

  // Left & Right cute rounded feet
  const makeFoot = () => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 16), shellMat);
    m.scale.set(1.0, 0.55, 1.35);
    return m;
  };
  lFoot.add(makeFoot());
  rFoot.add(makeFoot());

  // Head helmet (large cute spherical helmet)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.34, 0);
  head.add(headGroup);

  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.42, 40, 32), shellMat);
  helmet.scale.set(1.05, 0.98, 0.96);
  headGroup.add(helmet);

  // Dark indigo glass visor protruding slightly on the front
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.35, 40, 32), visorMat);
  visor.position.set(0, -0.02, 0.14);
  visor.scale.set(0.96, 0.78, 0.72);
  headGroup.add(visor);

  // Subtle glowing visor rim
  const visorRim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.012, 16, 64), rimMat);
  visorRim.position.set(0, -0.02, 0.33);
  visorRim.scale.set(1.06, 0.84, 1);
  headGroup.add(visorRim);

  // Expressive face group on the front of the visor
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, -0.02, 0.395);
  headGroup.add(faceGroup);

  const arcMesh = (rx: number, ry: number, start: number, end: number, thick = 0.016) => {
    const curve = new THREE.EllipseCurve(0, 0, rx, ry, start, end, false, 0);
    const pts = curve.getPoints(24).map((p) => new THREE.Vector3(p.x, p.y, 0));
    return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, thick, 10, false), glowMat);
  };

  // Happy curved eyes (^ ^)
  const leftEye = arcMesh(0.052, 0.044, 0.15, Math.PI - 0.15, 0.015);
  leftEye.position.set(-0.115, 0.025, 0);
  const rightEye = arcMesh(0.052, 0.044, 0.15, Math.PI - 0.15, 0.015);
  rightEye.position.set(0.115, 0.025, 0);
  faceGroup.add(leftEye, rightEye);

  // Tiny glowing smile arc
  const smile = arcMesh(0.042, 0.024, Math.PI + 0.35, Math.PI * 2 - 0.35, 0.014);
  smile.position.set(0, -0.042, 0);
  faceGroup.add(smile);

  const faceCtrl: LumiFaceCtrl = {
    update({ blink, talk, state, now }) {
      const sleeping = state === 'sleep';
      const alert = state === 'needs_attention' || state === 'failed';
      const eyeScaleY = sleeping ? 0.25 : Math.max(0.15, 1 - blink * 0.85);
      leftEye.scale.set(1, eyeScaleY, 1);
      rightEye.scale.set(1, eyeScaleY, 1);
      leftEye.rotation.z = alert ? 0.18 : 0;
      rightEye.rotation.z = alert ? -0.18 : 0;

      // Talking & state glow
      const talkScale = 1 + talk * 1.4;
      smile.scale.set(1 + talk * 0.3, talkScale, 1);
      const pulse = 0.78 + 0.22 * Math.sin(now * 3.5);
      rimMat.opacity = sleeping ? 0.35 : state === 'working' ? pulse : 0.85;
      glowMat.color.setHex(
        state === 'done' ? 0xa7f3d0
        : state === 'failed' ? 0xfca5a5
        : state === 'needs_attention' ? 0xfde68a
        : state === 'listening' ? 0xfed7aa
        : 0xd8c8ff,
      );
      visorMat.emissiveIntensity = sleeping ? 0.2 : 0.55;
    },
  };

  return { root, faceCtrl };
}
