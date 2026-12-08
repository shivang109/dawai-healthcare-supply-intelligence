import * as THREE from 'three';
import {
  createTerrazzoFloorTexture,
  createSidewalkTexture,
  createMarbleTexture,
  createWarmOakTexture,
  createExteriorFasciaTexture,
  createShutterBrandingTexture,
  createInteriorWallSignTexture,
  createCounterBadgeTexture,
  createAnimatedTelemetryScreen,
  createSoftGlowSpriteTexture,
  AnimatedTelemetryScreen,
} from './proceduralTextures';
import { buildShopkeeper, ShopkeeperRig } from './buildShopkeeper';

export interface PharmacySceneHandle {
  scene: THREE.Scene;
  shopkeeper: ShopkeeperRig;
  shutterGroup: THREE.Group;
  shutterRollDrum: THREE.Mesh;
  ceilingLights: Array<{
    panelMat: THREE.MeshStandardMaterial;
    light: THREE.PointLight | null;
    triggerDelay: number;
  }>;
  ledCoveMats: THREE.MeshStandardMaterial[];
  telemetryScreens: AnimatedTelemetryScreen[];
  counterScreenMesh: THREE.Mesh;
  counterScreenMat: THREE.MeshStandardMaterial;
  counterScreenCornersLocal: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  ambientParticles: THREE.Points;
  ambientBaseY: Float32Array;
  sunLight: THREE.DirectionalLight;
  crossBeaconMat: THREE.MeshStandardMaterial;
  doorwayGlowLight: THREE.PointLight;
  dispose: () => void;
}

export function buildPharmacyScene(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): PharmacySceneHandle {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdce7de);
  scene.fog = new THREE.FogExp2(0xdce7de, 0.032);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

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
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // --- LIGHTING RIG (Warm Key Light + Cool Sky/Ground Hemisphere + Progressive Interior Ceiling Lights) ---
  const hemiLight = new THREE.HemisphereLight(0xeef6ff, 0x5c685c, 0.85);
  hemiLight.position.set(0, 12, 4);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4e0, 1.55);
  sunLight.position.set(5.5, 9.5, 9.5);
  if (!isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 26;
    sunLight.shadow.camera.left = -7;
    sunLight.shadow.camera.right = 7;
    sunLight.shadow.camera.top = 7;
    sunLight.shadow.camera.bottom = -4;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  scene.add(sunLight);

  // Subtle exterior fill rim light
  const extFill = new THREE.DirectionalLight(0xcce4ff, 0.45);
  extFill.position.set(-6, 5, 7);
  scene.add(extFill);

  // --- PROCEDURAL MATERIALS ---
  const terrazzoTex = trackTex(createTerrazzoFloorTexture(maxAniso));
  const sidewalkTex = trackTex(createSidewalkTexture(maxAniso));
  const marbleTex = trackTex(createMarbleTexture(maxAniso));
  const oakTex = trackTex(createWarmOakTexture(maxAniso));
  const fasciaTex = trackTex(createExteriorFasciaTexture(maxAniso));
  const shutterTex = trackTex(createShutterBrandingTexture(maxAniso));
  const wallSignTex = trackTex(createInteriorWallSignTexture(maxAniso));
  const counterBadgeTex = trackTex(createCounterBadgeTexture(maxAniso));

  const interiorFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrazzoTex,
      roughness: 0.26,
      metalness: 0.06,
    })
  );
  const sidewalkMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sidewalkTex,
      roughness: 0.86,
      metalness: 0.02,
    })
  );
  const wallWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6f9f6,
      roughness: 0.72,
      metalness: 0.02,
    })
  );
  const concreteMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd5ddd6,
      roughness: 0.82,
      metalness: 0.05,
    })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2420,
      roughness: 0.34,
      metalness: 0.78,
    })
  );
  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcbd4cd,
      roughness: 0.28,
      metalness: 0.84,
    })
  );
  const fernMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f7942,
      roughness: 0.36,
      metalness: 0.35,
    })
  );
  const marbleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: marbleTex,
      roughness: 0.18,
      metalness: 0.06,
    })
  );
  const oakMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: oakTex,
      roughness: 0.44,
      metalness: 0.04,
    })
  );
  const shelfCabinetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fbf8,
      roughness: 0.42,
      metalness: 0.05,
    })
  );
  const glassShelfMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeaf6ff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
  );

  // Emissive LED cove materials (animated subtly in loop)
  const fernLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f7942,
      emissive: 0x4f7942,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    })
  );
  const azureLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x007fff,
      emissive: 0x007fff,
      emissiveIntensity: 0.0,
      roughness: 0.2,
    })
  );
  const ledCoveMats = [fernLedMat, azureLedMat];

  // --- GROUND: INTERIOR TERRAZZO & EXTERIOR SIDEWALK ---
  const interiorFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.4, 8.6)),
    interiorFloorMat
  );
  interiorFloor.rotation.x = -Math.PI / 2;
  interiorFloor.position.set(0, 0, -0.05);
  interiorFloor.receiveShadow = true;
  scene.add(interiorFloor);

  // Extended outdoor urban plaza/pavement (never a boxed floating void)
  const exteriorGround = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(36, 22)),
    sidewalkMat
  );
  exteriorGround.rotation.x = -Math.PI / 2;
  exteriorGround.position.set(0, -0.02, 15.2);
  exteriorGround.receiveShadow = true;
  scene.add(exteriorGround);

  // Subtle threshold metal strip between exterior & store interior
  const thresholdStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.03, 0.16)),
    brushedSteelMat
  );
  thresholdStrip.position.set(0, 0.015, 4.22);
  scene.add(thresholdStrip);

  // --- INTERIOR SHELL: BACK WALL, SIDE WALLS, COFFERED CEILING ---
  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.4, 4.1, 0.22)), wallWhiteMat);
  backWall.position.set(0, 2.05, -4.35);
  backWall.receiveShadow = true;
  scene.add(backWall);

  // Center raised architectural feature panel behind counter
  const featurePanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.4, 3.7, 0.14)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.55,
        metalness: 0.02,
      })
    )
  );
  featurePanel.position.set(0, 1.95, -4.18);
  featurePanel.receiveShadow = true;
  scene.add(featurePanel);

  // Back wall DAWAI illuminated sign plaque
  const wallSignMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.2, 1.0)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: wallSignTex,
        emissiveMap: wallSignTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.35,
        roughness: 0.25,
      })
    )
  );
  wallSignMesh.position.set(0, 2.86, -4.09);
  scene.add(wallSignMesh);

  // Left & Right walls
  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 4.1, 8.8)), wallWhiteMat);
  leftWall.position.set(-4.6, 2.05, 0);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 4.1, 8.8)), wallWhiteMat);
  rightWall.position.set(4.6, 2.05, 0);
  rightWall.receiveShadow = true;
  scene.add(rightWall);

  // Ceiling slab
  const ceiling = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.6, 0.24, 9.0)), wallWhiteMat);
  ceiling.position.set(0, 4.02, 0);
  scene.add(ceiling);

  // Ceiling Fern Green & Azure Blue LED Cove Strips
  const addLedStrip = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.MeshStandardMaterial) => {
    const strip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    strip.position.set(x, y, z);
    scene.add(strip);
  };
  // Long perimeter strips
  addLedStrip(0.08, 0.06, 7.8, -3.55, 3.88, 0.0, azureLedMat);
  addLedStrip(0.08, 0.06, 7.8, 3.55, 3.88, 0.0, azureLedMat);
  addLedStrip(0.08, 0.06, 7.2, -2.25, 3.88, 0.0, fernLedMat);
  addLedStrip(0.08, 0.06, 7.2, 2.25, 3.88, 0.0, fernLedMat);
  addLedStrip(4.6, 0.06, 0.08, 0, 3.88, -3.6, fernLedMat);
  addLedStrip(7.1, 0.06, 0.08, 0, 3.88, -3.95, azureLedMat);

  // 6 Progressive Recessed Ceiling Light Fixtures (3 rows x 2 cols, turn on front-to-back)
  const ceilingLights: PharmacySceneHandle['ceilingLights'] = [];
  const lightRowsZ = [2.4, 0.1, -2.2];
  lightRowsZ.forEach((zPos, rowIdx) => {
    [-1.4, 1.4].forEach((xPos, colIdx) => {
      const panelMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe6efe6,
          emissive: 0xf8fff6,
          emissiveIntensity: 0.0,
          roughness: 0.2,
        })
      );
      const panel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.04, 0.46)), panelMat);
      panel.position.set(xPos, 3.88, zPos);
      scene.add(panel);

      // Pair 1 central PointLight per row (keeps active light count lean for 60fps!)
      let light: THREE.PointLight | null = null;
      if (colIdx === 0) {
        light = new THREE.PointLight(0xf6fff8, 0.0, 12.5, 1.6);
        light.position.set(0, 3.55, zPos);
        scene.add(light);
      }

      ceilingLights.push({
        panelMat,
        light,
        triggerDelay: rowIdx * 0.34,
      });
    });
  });

  // --- EXTERIOR STOREFRONT FACADE & SIGNAGE (Z = +4.25) ---
  const leftPillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 4.3, 0.6)), concreteMat);
  leftPillar.position.set(-4.05, 2.15, 4.25);
  leftPillar.castShadow = true;
  leftPillar.receiveShadow = true;
  scene.add(leftPillar);

  const rightPillar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.5, 4.3, 0.6)), concreteMat);
  rightPillar.position.set(4.05, 2.15, 4.25);
  rightPillar.castShadow = true;
  rightPillar.receiveShadow = true;
  scene.add(rightPillar);

  // Exterior wing walls so the building extends cleanly to left & right
  const leftExtWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.0, 4.5, 0.5)), concreteMat);
  leftExtWing.position.set(-8.2, 2.25, 4.2);
  scene.add(leftExtWing);
  const rightExtWing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.0, 4.5, 0.5)), concreteMat);
  rightExtWing.position.set(8.2, 2.25, 4.2);
  scene.add(rightExtWing);

  // Top Illuminated DAWAI Fascia Box
  const fasciaBox = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.8, 1.28, 0.72)), darkMetalMat);
  fasciaBox.position.set(0, 3.92, 4.38);
  fasciaBox.castShadow = true;
  scene.add(fasciaBox);

  const fasciaFace = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(9.6, 1.18)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: fasciaTex,
        emissiveMap: fasciaTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.42,
        roughness: 0.32,
      })
    )
  );
  fasciaFace.position.set(0, 3.92, 4.75);
  scene.add(fasciaFace);

  // Exterior Illuminated Pharmacy Cross Beacon on right pillar + Doorway Warm Spill Light
  const crossBeaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f7942,
      emissive: 0x5cb85c,
      emissiveIntensity: 0.2,
      roughness: 0.25,
    })
  );
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(3.98, 2.55, 4.62);
  const beaconBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.56, 0.08)), darkMetalMat);
  beaconGroup.add(beaconBack);
  const crossV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.36, 0.05)), crossBeaconMat);
  crossV.position.z = 0.05;
  beaconGroup.add(crossV);
  const crossH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.12, 0.05)), crossBeaconMat);
  crossH.position.z = 0.05;
  beaconGroup.add(crossH);
  scene.add(beaconGroup);

  // Subtle architectural glass transom header above shutter opening
  const transomFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.82, 0.1, 0.22)), darkMetalMat);
  transomFrame.position.set(0, 3.49, 4.26);
  scene.add(transomFrame);

  // Warm interior spill light near doorway threshold (activates as shutter opens)
  const doorwayGlowLight = new THREE.PointLight(0xdff5e3, 0.0, 9.0, 1.5);
  doorwayGlowLight.position.set(0, 2.8, 3.7);
  scene.add(doorwayGlowLight);

  // Exterior Decorative Planters flanking the entrance (Composite 3-part planter + foliage)
  [-3.85, 3.85].forEach((px) => {
    const planterGroup = new THREE.Group();
    planterGroup.position.set(px, 0, 4.9);

    const pot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.56, 0.52)), darkMetalMat);
    pot.position.y = 0.28;
    pot.castShadow = true;
    planterGroup.add(pot);

    const rim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 0.06, 0.58)), fernMetalMat);
    rim.position.y = 0.57;
    planterGroup.add(rim);

    const foliageMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x48763c, roughness: 0.85, metalness: 0.02 })
    );
    for (let f = 0; f < 5; f++) {
      const leaf = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.48, 7)), foliageMat);
      const ang = (f / 5) * Math.PI * 2;
      leaf.position.set(Math.cos(ang) * 0.14, 0.78, Math.sin(ang) * 0.11);
      leaf.rotation.z = Math.cos(ang) * 0.25;
      leaf.rotation.x = Math.sin(ang) * 0.25;
      leaf.castShadow = true;
      planterGroup.add(leaf);
    }
    scene.add(planterGroup);
  });

  // --- ROLLING CORRUGATED STEEL SHUTTER (Z = +4.26) ---
  // Overhead shutter roller housing box & visible spinning steel drum
  const shutterHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(6.8, 0.42, 0.46)),
    darkMetalMat
  );
  shutterHousing.position.set(0, 3.26, 4.26);
  scene.add(shutterHousing);

  const shutterRollDrum = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 6.55, 16)),
    brushedSteelMat
  );
  shutterRollDrum.rotation.z = Math.PI / 2;
  shutterRollDrum.position.set(0, 3.16, 4.22);
  scene.add(shutterRollDrum);

  // Side vertical shutter guide tracks
  [-3.32, 3.32].forEach((tx) => {
    const track = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 3.25, 0.16)), brushedSteelMat);
    track.position.set(tx, 1.62, 4.26);
    scene.add(track);
  });

  // Movable Shutter Curtain (uses clipping plane y <= 3.12 so slats roll smoothly INTO the top box!)
  const shutterClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 3.14);
  renderer.localClippingEnabled = true;

  const shutterGroup = new THREE.Group();
  shutterGroup.position.set(0, 0, 4.26);
  scene.add(shutterGroup);

  const shutterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: shutterTex,
      roughness: 0.36,
      metalness: 0.68,
      clippingPlanes: [shutterClipPlane],
    })
  );
  const shutterPanel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.58, 3.12, 0.055)), shutterMat);
  shutterPanel.position.y = 1.62;
  shutterPanel.castShadow = true;
  shutterPanel.receiveShadow = true;
  shutterGroup.add(shutterPanel);

  // Heavy Fern-Green Bottom Lock Rail & Twin Chrome Handles (clipped cleanly into top drum too)
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f7942,
      roughness: 0.35,
      metalness: 0.42,
      clippingPlanes: [shutterClipPlane],
    })
  );
  const handleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6edf0,
      roughness: 0.22,
      metalness: 0.9,
      clippingPlanes: [shutterClipPlane],
    })
  );
  const bottomRail = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(6.62, 0.16, 0.1)), railMat);
  bottomRail.position.y = 0.08;
  shutterGroup.add(bottomRail);

  [-0.55, 0.55].forEach((hx) => {
    const handle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.045, 0.08)), handleMat);
    handle.position.set(hx, 0.08, 0.08);
    shutterGroup.add(handle);
  });

  // --- MEDICINE SHELVES & INSTANCED PHARMACY PRODUCTS (Left & Right Walls) ---
  const buildShelfBay = (x: number, z: number, facing: 1 | -1) => {
    const bay = new THREE.Group();
    bay.position.set(x, 0, z);

    // Back oak-accented clinical board
    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 3.05, 2.0)), shelfCabinetMat);
    back.position.set(-facing * 0.24, 1.525, 0);
    bay.add(back);

    // Side uprights
    [-0.98, 0.98].forEach((sz) => {
      const upright = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 3.05, 0.055)), shelfCabinetMat);
      upright.position.set(0, 1.525, sz);
      upright.castShadow = true;
      upright.receiveShadow = true;
      bay.add(upright);
    });

    // Lower storage drawer base
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.54, 1.98)), oakMat);
    base.position.set(0.01, 0.27, 0);
    base.receiveShadow = true;
    bay.add(base);

    // Top crown header with subtle fern LED edge
    const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.12, 2.02)), shelfCabinetMat);
    crown.position.set(0.01, 3.06, 0);
    bay.add(crown);

    const shelfLed = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.03, 1.88)), fernLedMat);
    shelfLed.position.set(facing * 0.16, 2.98, 0);
    bay.add(shelfLed);

    // 5 Glass shelves
    const shelfYs = [0.92, 1.38, 1.84, 2.3, 2.74];
    shelfYs.forEach((sy) => {
      const shelf = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.024, 1.9)), glassShelfMat);
      shelf.position.set(0, sy, 0);
      bay.add(shelf);
    });

    scene.add(bay);
    return shelfYs;
  };

  const bayZs = [2.2, 0.0, -2.2];
  const shelfSlots: Array<{ x: number; y: number; z: number; facing: 1 | -1 }> = [];

  bayZs.forEach((bz) => {
    const ysL = buildShelfBay(-4.22, bz, 1);
    ysL.forEach((y) => {
      for (let s = -0.78; s <= 0.78; s += 0.26) {
        shelfSlots.push({ x: -4.18, y: y + 0.014, z: bz + s, facing: 1 });
      }
    });
    const ysR = buildShelfBay(4.22, bz, -1);
    ysR.forEach((y) => {
      for (let s = -0.78; s <= 0.78; s += 0.26) {
        shelfSlots.push({ x: 4.18, y: y + 0.014, z: bz + s, facing: -1 });
      }
    });
  });

  // Populate 180+ realistic medicine boxes & pharmacy bottles via InstancedMesh
  const boxSlots = shelfSlots.filter((_, idx) => idx % 3 !== 2);
  const bottleSlots = shelfSlots.filter((_, idx) => idx % 3 === 2);

  const boxGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.19, 0.17));
  const boxMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.48,
      metalness: 0.04,
    })
  );
  const medicineBoxes = new THREE.InstancedMesh(boxGeo, boxMat, boxSlots.length);

  const bottleGeo = trackGeo(new THREE.CylinderGeometry(0.052, 0.055, 0.17, 10));
  const bottleMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.22,
      metalness: 0.12,
    })
  );
  const medicineBottles = new THREE.InstancedMesh(bottleGeo, bottleMat, bottleSlots.length);

  const boxPalette = [
    new THREE.Color(0xf6faf6),
    new THREE.Color(0x4f7942),
    new THREE.Color(0x007fff),
    new THREE.Color(0xdbece0),
    new THREE.Color(0xd6eaff),
    new THREE.Color(0x739c67),
  ];
  const bottlePalette = [
    new THREE.Color(0x8c5628), // amber apothecary bottle
    new THREE.Color(0xedf4eb),
    new THREE.Color(0x4f7942),
    new THREE.Color(0x1f85e6),
  ];

  const dummy = new THREE.Object3D();
  boxSlots.forEach((slot, i) => {
    const scaleY = 0.75 + ((i * 37) % 10) * 0.055;
    const scaleZ = 0.8 + ((i * 19) % 7) * 0.045;
    dummy.position.set(slot.x, slot.y + (0.19 * scaleY) / 2, slot.z);
    dummy.rotation.set(0, ((i % 5) - 2) * 0.04, 0);
    dummy.scale.set(1, scaleY, scaleZ);
    dummy.updateMatrix();
    medicineBoxes.setMatrixAt(i, dummy.matrix);
    medicineBoxes.setColorAt(i, boxPalette[i % boxPalette.length]);
  });
  medicineBoxes.instanceMatrix.needsUpdate = true;
  if (medicineBoxes.instanceColor) medicineBoxes.instanceColor.needsUpdate = true;
  medicineBoxes.computeBoundingSphere();
  scene.add(medicineBoxes);

  bottleSlots.forEach((slot, i) => {
    const scaleY = 0.82 + ((i * 29) % 8) * 0.05;
    dummy.position.set(slot.x, slot.y + (0.17 * scaleY) / 2, slot.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, scaleY, 1);
    dummy.updateMatrix();
    medicineBottles.setMatrixAt(i, dummy.matrix);
    medicineBottles.setColorAt(i, bottlePalette[i % bottlePalette.length]);
  });
  medicineBottles.instanceMatrix.needsUpdate = true;
  if (medicineBottles.instanceColor) medicineBottles.instanceColor.needsUpdate = true;
  medicineBottles.computeBoundingSphere();
  scene.add(medicineBottles);

  // --- TWO LIVE ANIMATED WALL TELEMETRY DISPLAYS (Left & Right Rear Flanks) ---
  const leftTelemetry = createAnimatedTelemetryScreen('left', maxAniso);
  const rightTelemetry = createAnimatedTelemetryScreen('right', maxAniso);
  const telemetryScreens = [leftTelemetry, rightTelemetry];

  const buildWallMonitor = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    screen: AnimatedTelemetryScreen
  ) => {
    const monGroup = new THREE.Group();
    monGroup.position.set(x, y, z);
    monGroup.rotation.y = rotY;

    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.56, 1.0, 0.06)), darkMetalMat);
    monGroup.add(frame);

    const glass = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.46, 0.9)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: screen.texture,
        })
      )
    );
    glass.position.z = 0.032;
    monGroup.add(glass);

    scene.add(monGroup);
  };

  buildWallMonitor(-3.22, 2.38, -3.96, 0.22, leftTelemetry);
  buildWallMonitor(3.22, 2.38, -3.96, -0.22, rightTelemetry);

  // --- PHARMACY RECEPTION COUNTER (Z = -1.1) ---
  const counterGroup = new THREE.Group();
  counterGroup.position.set(0, 0, -1.1);
  scene.add(counterGroup);

  // Recessed dark kickplate + glowing Fern Green LED underglow
  const kickplate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.1, 0.12, 0.72)), darkMetalMat);
  kickplate.position.set(0, 0.06, 0);
  counterGroup.add(kickplate);

  const counterUnderLed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.14, 0.03, 0.04)),
    fernLedMat
  );
  counterUnderLed.position.set(0, 0.035, 0.37);
  counterGroup.add(counterUnderLed);

  // White veined marble main front body
  const counterBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.28, 0.84, 0.84)), marbleMat);
  counterBody.position.set(0, 0.54, 0);
  counterBody.castShadow = true;
  counterBody.receiveShadow = true;
  counterGroup.add(counterBody);

  // Subtle azure LED accent stripe beneath the oak overhang
  const counterTopLed = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(4.32, 0.025, 0.03)),
    azureLedMat
  );
  counterTopLed.position.set(0, 0.965, 0.43);
  counterGroup.add(counterTopLed);

  // Warm natural oak countertop slab
  const counterTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(4.46, 0.09, 0.96)), oakMat);
  counterTop.position.set(0, 1.02, 0.02);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  counterGroup.add(counterTop);

  // Illuminated DAWAI branding plaque on counter front
  const counterBadge = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.18, 0.3)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: counterBadgeTex,
        emissiveMap: counterBadgeTex,
        emissive: 0xffffff,
        emissiveIntensity: 0.4,
        roughness: 0.25,
      })
    )
  );
  counterBadge.position.set(1.36, 0.62, 0.425);
  counterGroup.add(counterBadge);

  // Small realistic countertop props (left medicine organizer & right scanner/plant)
  const tray = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.04, 0.28)), shelfCabinetMat);
  tray.position.set(-1.55, 1.085, -0.05);
  counterGroup.add(tray);
  [-1.66, -1.54, -1.42].forEach((tx, idx) => {
    const miniBox = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.08, 0.14 + idx * 0.02, 0.1)),
      idx === 1 ? fernMetalMat : shelfCabinetMat
    );
    miniBox.position.set(tx, 1.17, -0.05);
    miniBox.castShadow = true;
    counterGroup.add(miniBox);
  });

  // Right countertop desk succulent pot
  const deskPot = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.065, 0.13, 14)),
    shelfCabinetMat
  );
  deskPot.position.set(1.66, 1.13, 0.12);
  counterGroup.add(deskPot);
  const deskPlant = new THREE.Mesh(
    trackGeo(new THREE.DodecahedronGeometry(0.09, 0)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x4f7942, roughness: 0.8 }))
  );
  deskPlant.position.set(1.66, 1.24, 0.12);
  counterGroup.add(deskPlant);

  // --- PHYSICALLY INTEGRATED 3D COUNTER DIGITAL DISPLAY TERMINAL ---
  // Mounted right on top of the reception counter! Our React Login/Signup UI projects directly onto its glass plane!
  const terminalGroup = new THREE.Group();
  terminalGroup.position.set(-0.08, 1.065, 0.06);
  counterGroup.add(terminalGroup);

  // Weighted brushed-aluminum counter pedestal base
  const pedBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.62, 0.035, 0.34)),
    darkMetalMat
  );
  pedBase.position.y = 0.018;
  terminalGroup.add(pedBase);

  const pedNeck = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.24, 0.08)),
    darkMetalMat
  );
  pedNeck.position.set(0, 0.13, -0.04);
  terminalGroup.add(pedNeck);

  // Tilted monitor frame
  const monitorTiltGroup = new THREE.Group();
  monitorTiltGroup.position.set(0, 0.68, 0.01);
  monitorTiltGroup.rotation.x = -0.07; // slight ergonomic tilt toward visitor
  terminalGroup.add(monitorTiltGroup);

  const SCREEN_W = 1.26;
  const SCREEN_H = 1.06;

  // Outer anodized dark bezel housing
  const monitorHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(SCREEN_W + 0.09, SCREEN_H + 0.11, 0.065)),
    darkMetalMat
  );
  monitorHousing.castShadow = true;
  monitorTiltGroup.add(monitorHousing);

  // Subtle glowing accent rim on bottom chin of the physical monitor
  const chinGlow = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.28, 0.014, 0.01)),
    azureLedMat
  );
  chinGlow.position.set(0, -(SCREEN_H / 2 + 0.028), 0.036);
  monitorTiltGroup.add(chinGlow);

  // Active inner display glass surface (starts dark standby, illuminates to crisp white/azure glow!)
  const counterScreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0f1713,
      emissive: 0xeef8f2,
      emissiveIntensity: 0.0,
      roughness: 0.12,
      metalness: 0.1,
    })
  );
  const counterScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H)),
    counterScreenMat
  );
  counterScreenMesh.position.z = 0.035;
  monitorTiltGroup.add(counterScreenMesh);

  // 4 local corners of counterScreenMesh (top-left, top-right, bottom-right, bottom-left)
  const counterScreenCornersLocal: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] = [
    new THREE.Vector3(-SCREEN_W / 2, SCREEN_H / 2, 0),
    new THREE.Vector3(SCREEN_W / 2, SCREEN_H / 2, 0),
    new THREE.Vector3(SCREEN_W / 2, -SCREEN_H / 2, 0),
    new THREE.Vector3(-SCREEN_W / 2, -SCREEN_H / 2, 0),
  ];

  // --- FLOATING AMBIENT LIGHT MOTES (Subtle Living Atmosphere Inside Pharmacy) ---
  const particleCount = 55;
  const positions = new Float32Array(particleCount * 3);
  const ambientBaseY = new Float32Array(particleCount);
  let pSeed = 1337;
  const pRand = () => {
    pSeed = (pSeed * 16807) % 2147483647;
    return (pSeed - 1) / 2147483646;
  };
  for (let i = 0; i < particleCount; i++) {
    positions[i * 3] = (pRand() - 0.5) * 7.6;
    const by = 0.5 + pRand() * 3.1;
    positions[i * 3 + 1] = by;
    ambientBaseY[i] = by;
    positions[i * 3 + 2] = -3.4 + pRand() * 7.2;
  }
  const particleGeo = trackGeo(new THREE.BufferGeometry());
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const glowSprite = trackTex(createSoftGlowSpriteTexture());
  const particleMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.085,
      map: glowSprite,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const ambientParticles = new THREE.Points(particleGeo, particleMat);
  ambientParticles.frustumCulled = false;
  scene.add(ambientParticles);

  // --- SHOPKEEPER CHARACTER ---
  const shopkeeper = buildShopkeeper();
  scene.add(shopkeeper.root);

  return {
    scene,
    shopkeeper,
    shutterGroup,
    shutterRollDrum,
    ceilingLights,
    ledCoveMats,
    telemetryScreens,
    counterScreenMesh,
    counterScreenMat,
    counterScreenCornersLocal,
    ambientParticles,
    ambientBaseY,
    sunLight,
    crossBeaconMat,
    doorwayGlowLight,
    dispose: () => {
      shopkeeper.dispose();
      telemetryScreens.forEach((s) => s.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
