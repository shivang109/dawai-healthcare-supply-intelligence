import * as THREE from 'three';
import { createContactShadowTexture } from './proceduralTextures';

export interface ShopkeeperRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  dispose: () => void;
}

/**
 * Builds an articulated, naturally proportioned 3D pharmacy shopkeeper wearing
 * an Orange (#F28C28) crew-neck T-shirt and charcoal trousers, pivoted cleanly
 * at bottom-center (y = 0) with grounded contact shadow.
 */
export function buildShopkeeper(): ShopkeeperRig {
  const root = new THREE.Group();
  root.name = 'DawaiShopkeeper';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Materials (varied roughness & metalness for realistic silhouette read)
  const orangeShirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf28c28, // Brand-specified Orange T-shirt accent
      roughness: 0.82,
      metalness: 0.02,
    })
  );
  const shirtTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd47114,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const trouserMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x242a32,
      roughness: 0.78,
      metalness: 0.05,
    })
  );
  const shoeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x15181c,
      roughness: 0.42,
      metalness: 0.12,
    })
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc88a62,
      roughness: 0.62,
      metalness: 0.02,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1818,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const badgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.1,
    })
  );
  const lanyardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f7942,
      roughness: 0.65,
      metalness: 0.05,
    })
  );

  // Soft floor contact shadow directly under character (y = 0.02 to prevent Z-fighting)
  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.95, 0.95)),
    trackMat(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
      })
    )
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.02;
  root.add(shadowPlane);

  // Pelvis pivot (natural human hip height ~0.92m for ~1.74m tall person)
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.92;
  root.add(pelvis);

  const hipBlock = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36, 0.16, 0.21)),
    trouserMat
  );
  hipBlock.castShadow = true;
  pelvis.add(hipBlock);

  // Belt
  const belt = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.375, 0.045, 0.222)),
    shoeMat
  );
  belt.position.y = 0.075;
  pelvis.add(belt);

  // Helper to build articulated leg
  const buildLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.04, 0);
    pelvis.add(hip);

    const thigh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.082, 0.068, 0.44, 14)),
      trouserMat
    );
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.44;
    hip.add(knee);

    const calf = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.065, 0.052, 0.41, 14)),
      trouserMat
    );
    calf.position.y = -0.205;
    calf.castShadow = true;
    knee.add(calf);

    const shoe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.075, 0.23)),
      shoeMat
    );
    shoe.position.set(0, -0.41, 0.045);
    shoe.castShadow = true;
    knee.add(shoe);

    return { hip, knee };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Torso (Orange T-Shirt)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  pelvis.add(torso);

  // Tapered athletic torso silhouette
  const chest = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.215, 0.18, 0.54, 18)),
    orangeShirtMat
  );
  chest.scale.set(1.06, 1, 0.62);
  chest.position.y = 0.27;
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  // Rounded shoulders cap
  const shoulderCap = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.11, 0.25, 8, 14)),
    orangeShirtMat
  );
  shoulderCap.rotation.z = Math.PI / 2;
  shoulderCap.scale.set(1, 1, 0.85);
  shoulderCap.position.y = 0.50;
  shoulderCap.castShadow = true;
  torso.add(shoulderCap);

  // Crew neck collar trim
  const collar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.082, 0.016, 10, 20)),
    shirtTrimMat
  );
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.555;
  torso.add(collar);

  // DAWAI Staff ID badge & fern-green lanyard on chest
  const lanyard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.025, 0.22, 0.01)),
    lanyardMat
  );
  lanyard.position.set(0.07, 0.41, 0.135);
  torso.add(lanyard);

  const idCard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.068, 0.095, 0.008)),
    badgeMat
  );
  idCard.position.set(0.07, 0.27, 0.14);
  torso.add(idCard);

  // Articulated Arms
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.255, 0.49, 0);
    torso.add(shoulder);

    // Orange T-shirt short sleeve
    const sleeve = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.072, 0.064, 0.2, 14)),
      orangeShirtMat
    );
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    // Upper bare arm below sleeve
    const upperArm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.052, 0.046, 0.14, 12)),
      skinMat
    );
    upperArm.position.y = -0.23;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.29;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.045, 0.036, 0.25, 12)),
      skinMat
    );
    forearm.position.y = -0.125;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.042, 12, 10)),
      skinMat
    );
    hand.scale.set(0.9, 1.15, 0.72);
    hand.position.y = -0.265;
    hand.castShadow = true;
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Neck & Head
  const head = new THREE.Group();
  head.position.y = 0.57;
  torso.add(head);

  const neck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.055, 0.062, 0.09, 12)),
    skinMat
  );
  neck.position.y = 0.04;
  head.add(neck);

  const cranium = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.118, 20, 18)),
    skinMat
  );
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.position.y = 0.17;
  cranium.castShadow = true;
  head.add(cranium);

  // Cropped dark hair cap
  const hairTop = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.123, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hairMat
  );
  hairTop.scale.set(0.93, 1.04, 1.02);
  hairTop.position.set(0, 0.185, -0.01);
  hairTop.castShadow = true;
  head.add(hairTop);

  const hairBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.19, 0.11, 0.09)),
    hairMat
  );
  hairBack.position.set(0, 0.14, -0.07);
  head.add(hairBack);

  // Subtle realistic facial detail (brows & nose silhouette without cartoonish look)
  const nose = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.022, 0.042, 0.028)),
    skinMat
  );
  nose.position.set(0, 0.16, 0.115);
  head.add(nose);

  return {
    root,
    pelvis,
    torso,
    head,
    leftHip: leftLeg.hip,
    rightHip: rightLeg.hip,
    leftKnee: leftLeg.knee,
    rightKnee: rightLeg.knee,
    leftShoulder: leftArm.shoulder,
    rightShoulder: rightArm.shoulder,
    leftElbow: leftArm.elbow,
    rightElbow: rightArm.elbow,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Drives the shopkeeper through the entire cinematic sequence:
 * 0.0s - 0.6s: Stands on sidewalk outside closed shutter
 * 0.6s - 1.9s: Walks naturally toward center shutter handle
 * 1.9s - 3.7s: Reaches down & manually lifts shutter overhead
 * 3.7s - 5.6s: Walks smoothly into store and steps behind right side of counter
 * 5.6s+:       Continuous natural idle animation (breathing, shelf checks, adjusting counter items)
 */
export function updateShopkeeperKinematics(
  rig: ShopkeeperRig,
  storyTime: number,
  elapsed: number
): void {
  // Helper for natural walk cycle
  const applyWalkCycle = (phaseRad: number, intensity: number) => {
    const s = Math.sin(phaseRad);
    rig.leftHip.rotation.x = s * 0.52 * intensity;
    rig.rightHip.rotation.x = -s * 0.52 * intensity;
    rig.leftKnee.rotation.x = Math.max(0, -s) * 0.58 * intensity;
    rig.rightKnee.rotation.x = Math.max(0, s) * 0.58 * intensity;
    rig.leftShoulder.rotation.x = -s * 0.42 * intensity;
    rig.rightShoulder.rotation.x = s * 0.42 * intensity;
    rig.leftElbow.rotation.x = -0.22 * intensity;
    rig.rightElbow.rotation.x = -0.22 * intensity;
    rig.pelvis.position.y = 0.92 + Math.abs(Math.cos(phaseRad)) * 0.032 * intensity;
  };

  // Reset lateral shoulder rotations by default
  rig.leftShoulder.rotation.z = 0.06;
  rig.rightShoulder.rotation.z = -0.06;
  rig.torso.rotation.x = 0;
  rig.torso.rotation.y = 0;
  rig.head.rotation.x = 0;
  rig.head.rotation.y = 0;

  if (storyTime < 0.6) {
    // Standing outside on left sidewalk facing shutter
    rig.root.position.set(-1.55, 0, 5.75);
    rig.root.rotation.y = Math.PI * 0.72;
    applyWalkCycle(0, 0);
    rig.pelvis.position.y = 0.92 + Math.sin(elapsed * 2.1) * 0.006;
    rig.head.rotation.y = Math.sin(elapsed * 1.2) * 0.08;
  } else if (storyTime < 1.9) {
    // Walking naturally to center shutter handle (0, 0, 4.72)
    const p = smoothstep(0.6, 1.9, storyTime);
    rig.root.position.set(
      THREE.MathUtils.lerp(-1.55, 0.0, p),
      0,
      THREE.MathUtils.lerp(5.75, 4.72, p)
    );
    rig.root.rotation.y = THREE.MathUtils.lerp(Math.PI * 0.72, Math.PI, p);
    const fadeEnds = Math.sin(p * Math.PI);
    applyWalkCycle(storyTime * 7.2, Math.min(1, fadeEnds * 1.6));
  } else if (storyTime < 3.7) {
    // Facing shutter (-Z, rotY = PI), bends slightly to grip handle, then pushes upward!
    rig.root.position.set(0.0, 0, 4.72);
    rig.root.rotation.y = Math.PI;
    applyWalkCycle(0, 0);

    if (storyTime < 2.25) {
      // Crouch/reach forward to grab handle
      const grab = smoothstep(1.9, 2.25, storyTime);
      rig.torso.rotation.x = 0.28 * grab;
      rig.leftShoulder.rotation.x = -0.95 * grab;
      rig.rightShoulder.rotation.x = -0.95 * grab;
      rig.leftElbow.rotation.x = -0.45 * grab;
      rig.rightElbow.rotation.x = -0.45 * grab;
      rig.pelvis.position.y = 0.92 - 0.06 * grab;
    } else {
      // Smoothly lift arms overhead synchronized with rising shutter
      const lift = smoothstep(2.25, 3.6, storyTime);
      rig.torso.rotation.x = THREE.MathUtils.lerp(0.28, -0.06, lift);
      rig.pelvis.position.y = THREE.MathUtils.lerp(0.86, 0.94, lift);
      rig.leftShoulder.rotation.x = THREE.MathUtils.lerp(-0.95, -2.75, lift);
      rig.rightShoulder.rotation.x = THREE.MathUtils.lerp(-0.95, -2.75, lift);
      rig.leftElbow.rotation.x = THREE.MathUtils.lerp(-0.45, -0.15, lift);
      rig.rightElbow.rotation.x = THREE.MathUtils.lerp(-0.45, -0.15, lift);
      rig.head.rotation.x = -0.25 * lift;
    }
  } else if (storyTime < 5.7) {
    // Walk gracefully into the store, stepping around right side of the reception counter
    const t = smoothstep(3.7, 5.7, storyTime);
    // Curved path: (0, 4.72) -> (2.05, 1.4) -> (1.65, -2.15) behind right side of counter
    const p0x = 0.0;
    const p0z = 4.72;
    const p1x = 2.35;
    const p1z = 1.25;
    const p2x = 1.62;
    const p2z = -2.05;

    const inv = 1 - t;
    const x = inv * inv * p0x + 2 * inv * t * p1x + t * t * p2x;
    const z = inv * inv * p0z + 2 * inv * t * p1z + t * t * p2z;
    rig.root.position.set(x, 0, z);

    // Tangent direction while walking, settling to face visitor (+Z / slightly toward counter)
    const dx = 2 * inv * (p1x - p0x) + 2 * t * (p2x - p1x);
    const dz = 2 * inv * (p1z - p0z) + 2 * t * (p2z - p1z);
    const walkYaw = Math.atan2(dx, dz);
    const turnToVisitor = smoothstep(0.76, 1.0, t);
    rig.root.rotation.y = THREE.MathUtils.lerp(walkYaw, -0.35, turnToVisitor);

    const strideIntensity = Math.sin(t * Math.PI);
    applyWalkCycle(storyTime * 7.6, Math.min(1, strideIntensity * 1.5));
  } else {
    // Inside store behind right side of pharmacy counter — continuous, natural idle behavior!
    const idleT = elapsed;
    rig.root.position.set(1.62, 0, -2.05);
    applyWalkCycle(0, 0);

    // Subtle weight shift and breathing
    rig.pelvis.position.y = 0.92 + Math.sin(idleT * 1.9) * 0.008;
    rig.root.rotation.y = -0.35 + Math.sin(idleT * 0.42) * 0.18;
    rig.torso.rotation.y = Math.sin(idleT * 0.55) * 0.1;

    // Periodic gentle counter/product adjustment gesture every ~7 seconds
    const gestureWave = Math.max(0, Math.sin(idleT * 0.65 - 0.8));
    const gesture = gestureWave * gestureWave;

    // Right arm gently adjusts a medicine tray on the counter / shelf
    rig.rightShoulder.rotation.x = -0.22 - gesture * 0.58;
    rig.rightShoulder.rotation.z = -0.08 - gesture * 0.14;
    rig.rightElbow.rotation.x = -0.35 - gesture * 0.62;

    // Left arm rests naturally near counter edge with subtle micro-motion
    rig.leftShoulder.rotation.x = -0.18 - Math.sin(idleT * 0.9) * 0.06;
    rig.leftElbow.rotation.x = -0.42 + Math.sin(idleT * 0.9) * 0.05;

    // Natural head gaze glancing between counter display, shelves, and visitor
    rig.head.rotation.y = Math.sin(idleT * 0.52) * 0.24;
    rig.head.rotation.x = 0.04 + gesture * 0.12;
  }
}
