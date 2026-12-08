import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPharmacyScene } from './buildPharmacyScene';
import { updateShopkeeperKinematics } from './buildShopkeeper';

export type Auth3DStage =
  | 'exterior'
  | 'opening'
  | 'entering'
  | 'activating'
  | 'ready';

export interface ProjectedScreenRect {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  visible: boolean;
}

interface Pharmacy3DCanvasProps {
  /** Monotonic counter incremented when user clicks "Replay 3D Opening" */
  replayToken: number;
  /** True when user skips intro, prefers reduced motion, or already watched intro this session */
  skipToReady: boolean;
  /** True when OS/user prefers reduced motion */
  reducedMotion?: boolean;
  /** Called only when coarse stage changes (never per-frame) */
  onStageChange: (stage: Auth3DStage) => void;
  /** Called imperatively on frame updates to position the counter screen DOM wrapper without React re-renders */
  onProjectCounterRect: (rect: ProjectedScreenRect) => void;
  /** Called if WebGL cannot be initialized */
  onWebGLUnavailable: () => void;
}

// Pre-allocated math helpers at module scope (Zero GC inside render loop)
const _c0 = new THREE.Vector3();
const _c1 = new THREE.Vector3();
const _c2 = new THREE.Vector3();
const _c3 = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3(0, 1.85, 3.8);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const Pharmacy3DCanvas: React.FC<Pharmacy3DCanvasProps> = ({
  replayToken,
  skipToReady,
  reducedMotion = false,
  onStageChange,
  onProjectCounterRect,
  onWebGLUnavailable,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);

  // Store latest callbacks & imperative animation control flags in refs so WebGL never tears down on UI updates
  const callbacksRef = useRef({
    onStageChange,
    onProjectCounterRect,
    onWebGLUnavailable,
  });
  callbacksRef.current = {
    onStageChange,
    onProjectCounterRect,
    onWebGLUnavailable,
  };

  const controlRef = useRef({
    storyTime: skipToReady ? 7.2 : 0,
    lastStage: (skipToReady ? 'ready' : 'exterior') as Auth3DStage,
    skipRequested: skipToReady,
    reducedMotion,
    lastReplayToken: replayToken,
  });
  controlRef.current.reducedMotion = reducedMotion;

  // React to Skip Intro or Replay Opening without tearing down Three.js!
  useEffect(() => {
    if (replayToken !== controlRef.current.lastReplayToken) {
      controlRef.current.lastReplayToken = replayToken;
      controlRef.current.storyTime = 0;
      controlRef.current.skipRequested = false;
      controlRef.current.lastStage = 'exterior';
      callbacksRef.current.onStageChange('exterior');
      return;
    }
    if (skipToReady && controlRef.current.storyTime < 6.8) {
      controlRef.current.skipRequested = true;
      controlRef.current.storyTime = 7.2;
      controlRef.current.lastStage = 'ready';
      callbacksRef.current.onStageChange('ready');
    }
  }, [replayToken, skipToReady]);

  // Initialize Three.js WebGLRenderer & 3D Pharmacy Scene ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      callbacksRef.current.onWebGLUnavailable();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const initialW = container.clientWidth || window.innerWidth;
    const initialH = container.clientHeight || window.innerHeight;
    renderer.setSize(initialW, initialH);

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const camera = new THREE.PerspectiveCamera(44, initialW / initialH, 0.1, 80);
    if (controlRef.current.skipRequested) {
      camera.position.set(-0.06, 1.78, 1.38);
      _camCurrentLook.set(-0.06, 1.72, -1.02);
    } else {
      camera.position.set(0.35, 1.88, 9.1);
      _camCurrentLook.set(0, 1.85, 3.8);
    }
    camera.lookAt(_camCurrentLook);

    const pharmacy = buildPharmacyScene(renderer, isSoftwareGl);

    // Mandatory studio environment map for metallic shutter, glass shelves, marble counter & aluminum monitor bezel
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    pharmacy.scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    if (!isSoftwareGl) {
      renderer.compile(pharmacy.scene, camera);
    }

    // Handle WebGL context loss / restoration safely
    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Responsive resizing via ResizeObserver
    let viewW = initialW;
    let viewH = initialH;
    const handleResize = () => {
      if (!container) return;
      viewW = Math.max(1, container.clientWidth || window.innerWidth);
      viewH = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = viewW / viewH;
      // Slightly widen FOV on narrow portrait mobile so the whole counter + shelves remain nicely framed
      camera.fov = viewW < 640 ? 54 : viewW < 1024 ? 48 : 44;
      camera.updateProjectionMatrix();
      renderer.setSize(viewW, viewH);
    };
    handleResize();

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Animation loop with exact software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    let lastTimestamp = performance.now();
    let elapsed = 0;
    let lastTelemetryRefresh = -1;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      elapsed += dt;

      if (!contextLost) {
        controlRef.current.storyTime += dt;
        const st = controlRef.current.storyTime;

        // 1. Update Coarse UI Stage (exterior -> opening -> entering -> activating -> ready)
        const nextStage: Auth3DStage =
          st < 1.9
            ? 'exterior'
            : st < 3.7
            ? 'opening'
            : st < 5.65
            ? 'entering'
            : st < 6.45
            ? 'activating'
            : 'ready';

        if (nextStage !== controlRef.current.lastStage) {
          controlRef.current.lastStage = nextStage;
          callbacksRef.current.onStageChange(nextStage);
        }

        // 2. Rolling Corrugated 3D Shutter Elevation (2.15s -> 3.65s)
        const shutterProgress = smoothstep(2.15, 3.65, st);
        pharmacy.shutterGroup.position.y = shutterProgress * 3.16;
        pharmacy.shutterRollDrum.rotation.x = shutterProgress * Math.PI * 6;

        // 3. Progressive Ceiling Lights Boot-Up (front-to-back as shutter rises!)
        pharmacy.ceilingLights.forEach((fixture) => {
          const onProgress = smoothstep(
            2.35 + fixture.triggerDelay,
            2.95 + fixture.triggerDelay,
            st
          );
          const subtleBreath = 0.96 + Math.sin(elapsed * 1.4 + fixture.triggerDelay * 4) * 0.04;
          fixture.panelMat.emissiveIntensity = onProgress * 1.15 * subtleBreath;
          if (fixture.light) {
            fixture.light.intensity = onProgress * 3.8 * subtleBreath;
          }
        });

        // 4. Fern Green & Azure Blue LED Cove Strips + Exterior Cross Beacon & Doorway Spill
        const ledPower = smoothstep(2.7, 3.8, st);
        const pulse = controlRef.current.reducedMotion ? 0 : Math.sin(elapsed * 1.6) * 0.16;
        const cosPulse = controlRef.current.reducedMotion ? 0 : Math.cos(elapsed * 1.3) * 0.18;
        pharmacy.ledCoveMats[0].emissiveIntensity = ledPower * (1.25 + pulse);
        pharmacy.ledCoveMats[1].emissiveIntensity = ledPower * (1.35 + cosPulse);
        pharmacy.crossBeaconMat.emissiveIntensity = 0.25 + ledPower * (1.1 + pulse);
        pharmacy.doorwayGlowLight.intensity = shutterProgress * 2.6;

        // 5. Animated Wall Telemetry Displays (update texture at ~12fps for smooth, ultra-low CPU cost)
        const telemetryPower = smoothstep(3.3, 4.4, st);
        if (elapsed - lastTelemetryRefresh > (controlRef.current.reducedMotion ? 0.5 : 0.08)) {
          lastTelemetryRefresh = elapsed;
          pharmacy.telemetryScreens.forEach((scr) => scr.update(elapsed, telemetryPower));
        }

        // 6. Physical 3D Counter Monitor Glass Illumination
        const counterScreenPower = smoothstep(5.55, 6.35, st);
        pharmacy.counterScreenMat.emissiveIntensity =
          counterScreenPower * (0.95 + (controlRef.current.reducedMotion ? 0 : Math.sin(elapsed * 1.8) * 0.04));

        // 7. Ambient Floating Light Motes Inside Pharmacy
        const posAttr = pharmacy.ambientParticles.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const pMat = pharmacy.ambientParticles.material as THREE.PointsMaterial;
        pMat.opacity = controlRef.current.reducedMotion ? 0.18 * ledPower : ledPower * 0.42;
        if (ledPower > 0.05 && !controlRef.current.reducedMotion) {
          for (let i = 0; i < posAttr.count; i++) {
            const baseY = pharmacy.ambientBaseY[i];
            posAttr.setY(i, baseY + Math.sin(elapsed * 0.55 + i * 0.7) * 0.14);
          }
          posAttr.needsUpdate = true;
        }

        // 8. Articulated 3D Shopkeeper Kinematics (walk -> lift shutter -> enter behind counter -> continuous idle!)
        updateShopkeeperKinematics(
          pharmacy.shopkeeper,
          st,
          controlRef.current.reducedMotion ? 0 : elapsed
        );

        // 9. Smooth Damped Cinematic Camera Choreography
        if (st < 1.9) {
          // Exterior establishing view of DAWAI shop + walking orange-shirt shopkeeper
          const p = smoothstep(0, 1.9, st);
          _camTargetPos.set(
            THREE.MathUtils.lerp(0.42, 0.18, p),
            1.88,
            THREE.MathUtils.lerp(9.15, 8.2, p)
          );
          _camLookAt.set(0, 1.82, 3.8);
        } else if (st < 3.7) {
          // Watching shutter rise & interior lights switch on
          const p = smoothstep(1.9, 3.7, st);
          _camTargetPos.set(
            THREE.MathUtils.lerp(0.18, 0.05, p),
            THREE.MathUtils.lerp(1.88, 1.82, p),
            THREE.MathUtils.lerp(8.2, 6.2, p)
          );
          _camLookAt.set(0, 1.82, THREE.MathUtils.lerp(3.8, 0.2, p));
        } else if (st < 5.65) {
          // Gliding smoothly through doorway into the modern animated pharmacy interior
          const p = smoothstep(3.7, 5.65, st);
          _camTargetPos.set(
            THREE.MathUtils.lerp(0.05, -0.06, p),
            THREE.MathUtils.lerp(1.82, 1.78, p),
            THREE.MathUtils.lerp(6.2, 1.48, p)
          );
          _camLookAt.set(
            THREE.MathUtils.lerp(0, -0.06, p),
            THREE.MathUtils.lerp(1.82, 1.72, p),
            THREE.MathUtils.lerp(0.2, -1.02, p)
          );
        } else {
          // Settled at pharmacy counter with ultra-subtle living camera drift (zero drift when reducedMotion)
          const driftX = controlRef.current.reducedMotion ? 0 : Math.sin(elapsed * 0.32) * 0.045;
          const driftY = controlRef.current.reducedMotion ? 0 : Math.cos(elapsed * 0.27) * 0.018;
          // Slightly further back on narrow screens so entire counter monitor + shopkeeper remain visible
          const counterZ = viewW < 640 ? 1.86 : viewW < 1024 ? 1.56 : 1.38;
          _camTargetPos.set(-0.06 + driftX, 1.77 + driftY, counterZ);
          _camLookAt.set(-0.06 + driftX * 0.35, 1.72, -1.02);
        }

        // Exponential damping for silky physical camera momentum (instant snap if skipped)
        const dampRate = controlRef.current.skipRequested ? 18 : 4.2;
        if (controlRef.current.skipRequested && st > 7.45) {
          controlRef.current.skipRequested = false;
        }
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, dampRate, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, dampRate, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, dampRate, dt);

        _camCurrentLook.x = THREE.MathUtils.damp(_camCurrentLook.x, _camLookAt.x, dampRate, dt);
        _camCurrentLook.y = THREE.MathUtils.damp(_camCurrentLook.y, _camLookAt.y, dampRate, dt);
        _camCurrentLook.z = THREE.MathUtils.damp(_camCurrentLook.z, _camLookAt.z, dampRate, dt);
        camera.lookAt(_camCurrentLook);
        camera.updateMatrixWorld();

        // 10. Render 3D Scene
        renderer.render(pharmacy.scene, camera);

        // 11. Project the 4 world-space corners of the physical 3D counter display into viewport pixels
        pharmacy.counterScreenMesh.updateWorldMatrix(true, false);
        const wm = pharmacy.counterScreenMesh.matrixWorld;
        _c0.copy(pharmacy.counterScreenCornersLocal[0]).applyMatrix4(wm).project(camera);
        _c1.copy(pharmacy.counterScreenCornersLocal[1]).applyMatrix4(wm).project(camera);
        _c2.copy(pharmacy.counterScreenCornersLocal[2]).applyMatrix4(wm).project(camera);
        _c3.copy(pharmacy.counterScreenCornersLocal[3]).applyMatrix4(wm).project(camera);

        const x0 = (_c0.x * 0.5 + 0.5) * viewW;
        const y0 = (-_c0.y * 0.5 + 0.5) * viewH;
        const x1 = (_c1.x * 0.5 + 0.5) * viewW;
        const y1 = (-_c1.y * 0.5 + 0.5) * viewH;
        const x2 = (_c2.x * 0.5 + 0.5) * viewW;
        const y2 = (-_c2.y * 0.5 + 0.5) * viewH;
        const x3 = (_c3.x * 0.5 + 0.5) * viewW;
        const y3 = (-_c3.y * 0.5 + 0.5) * viewH;

        const minX = Math.min(x0, x1, x2, x3);
        const maxX = Math.max(x0, x1, x2, x3);
        const minY = Math.min(y0, y1, y2, y3);
        const maxY = Math.max(y0, y1, y2, y3);

        callbacksRef.current.onProjectCounterRect({
          centerX: (minX + maxX) * 0.5,
          centerY: (minY + maxY) * 0.5,
          width: maxX - minX,
          height: maxY - minY,
          visible: _c0.z < 1 && _c2.z < 1 && counterScreenPower > 0.08,
        });
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      envTarget.dispose();
      pharmacy.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="fixed inset-0 z-0 w-full h-full overflow-hidden" />;
};
