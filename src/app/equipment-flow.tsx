"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { editingAppIcons } from "./equipment-data";

export type EquipmentKind =
  | "cursor"
  | "microphone"
  | "monitor"
  | "keyboard"
  | "square"
  | "cube"
  | "circle"
  | "sparkle";

export const equipmentKinds: EquipmentKind[] = [
  "cursor",
  "microphone",
  "monitor",
  "keyboard",
  "square",
  "cube",
  "circle",
  "sparkle",
];

const pinkPalette = ["#ffefee", "#fc7f81"];

type RenderQuality = "low" | "balanced" | "high";

type NavigatorWithDeviceHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

function getRenderProfile() {
  const deviceNavigator = navigator as NavigatorWithDeviceHints;
  const userAgent = navigator.userAgent;
  const isMobile = window.matchMedia("(max-width: 640px)").matches;
  const isIPad =
    /iPad/.test(userAgent) || (userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const isCompactViewport = window.matchMedia("(max-width: 1024px)").matches;
  const isAndroidTablet =
    /Android/.test(userAgent) && Math.min(window.innerWidth, window.innerHeight) >= 600;
  const isTablet = isIPad || isAndroidTablet;
  const logicalCores = navigator.hardwareConcurrency || 4;
  const deviceMemory = deviceNavigator.deviceMemory;
  const pixelWorkload =
    window.innerWidth * window.innerHeight * Math.min(window.devicePixelRatio || 1, 2) ** 2;
  const shouldSaveResources =
    deviceNavigator.connection?.saveData === true ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let quality: RenderQuality = "high";

  if (
    isMobile ||
    shouldSaveResources ||
    logicalCores <= 4 ||
    (deviceMemory !== undefined && deviceMemory <= 4)
  ) {
    quality = "low";
  } else if (
    isTablet ||
    isCompactViewport ||
    logicalCores <= 8 ||
    (deviceMemory !== undefined && deviceMemory <= 8) ||
    pixelWorkload >= 8_000_000
  ) {
    quality = "balanced";
  }

  return {
    quality,
    isMobile,
    isTablet,
    logicalCores,
    deviceMemory,
  };
}

function createRoundedSquare(size: number, radius: number) {
  const half = size / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-half + radius, -half);
  shape.lineTo(half - radius, -half);
  shape.quadraticCurveTo(half, -half, half, -half + radius);
  shape.lineTo(half, half - radius);
  shape.quadraticCurveTo(half, half, half - radius, half);
  shape.lineTo(-half + radius, half);
  shape.quadraticCurveTo(-half, half, -half, half - radius);
  shape.lineTo(-half, -half + radius);
  shape.quadraticCurveTo(-half, -half, -half + radius, -half);
  return shape;
}

function createIconFaceGeometry(shape: THREE.Shape, size: number) {
  const geometry = new THREE.ShapeGeometry(shape, 10);
  const positions = geometry.getAttribute("position");
  const uvs = new Float32Array(positions.count * 2);
  for (let index = 0; index < positions.count; index += 1) {
    uvs[index * 2] = positions.getX(index) / size + 0.5;
    uvs[index * 2 + 1] = positions.getY(index) / size + 0.5;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

// 機材モデルは種類ごとにパーツを1ジオメトリへ統合し、全インスタンスで共有する
function createEquipmentGeometry(kind: EquipmentKind) {
  const parts: THREE.BufferGeometry[] = [];

  const pushPart = (geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0, rotateX = 0) => {
    if (rotateX !== 0) geometry.rotateX(rotateX);
    if (x !== 0 || y !== 0 || z !== 0) geometry.translate(x, y, z);
    parts.push(geometry);
  };

  if (kind === "cursor") {
    // 定番のマウスカーソル形: 左辺が垂直、右は斜辺、下に小さな尾
    const shape = new THREE.Shape();
    shape.moveTo(-0.61, 1);
    shape.lineTo(-0.61, -0.77);
    shape.lineTo(-0.21, -0.36);
    shape.lineTo(0.075, -1);
    shape.lineTo(0.32, -0.9);
    shape.lineTo(0.04, -0.25);
    shape.lineTo(0.61, -0.25);
    shape.closePath();
    const cursor = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: false,
      curveSegments: 1,
    });
    cursor.center();
    parts.push(cursor);
  }

  if (kind === "microphone") {
    // 頭部の丸みがカクカクに見えないよう、円周とドーム曲線の分割数を増やす
    const head = new THREE.CapsuleGeometry(0.35, 0.48, 4, 24);
    pushPart(head, 0, 0.4, 0);
    pushPart(new THREE.BoxGeometry(0.16, 0.75, 0.16), 0, -0.32, 0);
    pushPart(new THREE.BoxGeometry(1.05, 0.12, 0.62), 0, -0.78, 0);
    pushPart(new THREE.BoxGeometry(0.12, 0.9, 0.12), -0.55, 0.05, 0);
    pushPart(new THREE.BoxGeometry(0.12, 0.9, 0.12), 0.55, 0.05, 0);
  }

  if (kind === "monitor") {
    pushPart(new THREE.BoxGeometry(1.95, 1.18, 0.2), 0, 0.22, 0);
    pushPart(new THREE.BoxGeometry(1.62, 0.84, 0.035), 0, 0.26, 0.118);
    pushPart(new THREE.BoxGeometry(0.18, 0.58, 0.18), 0, -0.62, 0);
    pushPart(new THREE.BoxGeometry(1.05, 0.12, 0.55), 0, -0.92, 0);
  }

  if (kind === "keyboard") {
    pushPart(new THREE.BoxGeometry(2.15, 0.18, 0.92), 0, 0, 0, -0.08);
    pushPart(new THREE.BoxGeometry(1.82, 0.05, 0.64), 0, 0.13, 0, -0.08);
  }

  if (kind === "square") {
    // アイコンタイル(角丸が大きい)と区別するため角は控えめに丸める
    const shape = createRoundedSquare(1.6, 0.09);
    const square = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18,
      bevelEnabled: false,
      curveSegments: 4,
    });
    square.center();
    parts.push(square);
  }

  if (kind === "cube") {
    // squareは薄い板なので、角の丸まりもない厚みのある完全な正方形を別途用意する
    parts.push(new THREE.BoxGeometry(1.6, 1.6, 1.6));
  }

  if (kind === "circle") {
    // 円盤の面が正面を向くようにする (CylinderGeometryの軸はY方向のため90度回転)
    const disc = new THREE.CylinderGeometry(0.82, 0.82, 0.14, 28);
    disc.rotateX(Math.PI / 2);
    parts.push(disc);
  }

  if (kind === "sparkle") {
    // ✨: 4点のきらきら1つ。横方向の半径を短くして縦長にする
    const radiusY = 0.85;
    const radiusX = 0.55;
    const depth = 0.16;
    const bulge = 0.07;
    const shape = new THREE.Shape();
    shape.moveTo(0, radiusY);
    shape.quadraticCurveTo(radiusX * bulge, radiusY * bulge, radiusX, 0);
    shape.quadraticCurveTo(radiusX * bulge, -radiusY * bulge, 0, -radiusY);
    shape.quadraticCurveTo(-radiusX * bulge, -radiusY * bulge, -radiusX, 0);
    shape.quadraticCurveTo(-radiusX * bulge, radiusY * bulge, 0, radiusY);
    shape.closePath();
    const sparkle = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      curveSegments: 5,
    });
    sparkle.translate(0, 0, -depth / 2);
    parts.push(sparkle);
  }

  if (parts.length === 1) return parts[0];

  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error(`failed to merge equipment geometry: ${kind}`);
  for (const part of parts) part.dispose();
  return merged;
}

export type IconAssets = {
  bodyGeometry: THREE.BufferGeometry;
  faceGeometry: THREE.BufferGeometry;
  sideMaterial: THREE.MeshBasicMaterial;
  faceMaterial: THREE.MeshBasicMaterial;
};

const equipmentGeometryCache = new Map<EquipmentKind, THREE.BufferGeometry>();
const equipmentMaterialCache = new Map<string, THREE.MeshBasicMaterial>();
const iconTextureCache = new Map<string, THREE.Texture>();
const iconAssetCache = new Map<string, IconAssets>();

export function getEquipmentGeometry(kind: EquipmentKind) {
  let geometry = equipmentGeometryCache.get(kind);
  if (!geometry) {
    geometry = createEquipmentGeometry(kind);
    equipmentGeometryCache.set(kind, geometry);
  }
  return geometry;
}

export function getEquipmentMaterial(color: string) {
  let material = equipmentMaterialCache.get(color);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color });
    equipmentMaterialCache.set(color, material);
  }
  return material;
}

let iconBodyGeometry: THREE.BufferGeometry | null = null;

function getIconBodyGeometry() {
  if (!iconBodyGeometry) {
    // ボディ形状は全アイコンで同一のため、1ジオメトリを生成して共有する
    const size = 1.82;
    const depth = 0.36;
    const shape = createRoundedSquare(size, 0.2);
    iconBodyGeometry = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      curveSegments: 10,
    });
    iconBodyGeometry.translate(0, 0, -depth / 2);
  }
  return iconBodyGeometry;
}

export function getIconAssets(
  config: (typeof editingAppIcons)[number],
  renderer: THREE.WebGLRenderer,
) {
  const cached = iconAssetCache.get(config.name);
  if (cached) return cached;

  const bodyGeometry = getIconBodyGeometry();

  const size = 1.82;
  const depth = 0.36;
  const shape = createRoundedSquare(size, 0.2);

  // 表面と裏面を1ジオメトリに統合して描画呼び出しを削る
  const faceOffset = depth / 2 + 0.002;
  const baseFace = createIconFaceGeometry(shape, size);
  const frontFace = baseFace.clone();
  frontFace.translate(0, 0, faceOffset);
  const backFace = baseFace.clone();
  const backUvs = backFace.getAttribute("uv");
  for (let index = 0; index < backUvs.count; index += 1) {
    backUvs.setX(index, 1 - backUvs.getX(index));
  }
  backFace.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI));
  backFace.translate(0, 0, -faceOffset);
  baseFace.dispose();
  const faceGeometry = mergeGeometries([frontFace, backFace], false);
  frontFace.dispose();
  backFace.dispose();
  if (!faceGeometry) throw new Error(`failed to merge icon face: ${config.name}`);

  let texture = iconTextureCache.get(config.image);
  if (!texture) {
    texture = new THREE.TextureLoader().load(config.image);
    texture.colorSpace = THREE.SRGBColorSpace;
    // 装飾用の小さなアイコンなので異方性は控えめで十分
    texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
    iconTextureCache.set(config.image, texture);
  }

  const sideMaterial = new THREE.MeshBasicMaterial({ color: config.sideColor });
  const faceMaterial = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.02,
  });

  const assets: IconAssets = {
    bodyGeometry,
    faceGeometry,
    sideMaterial,
    faceMaterial,
  };
  iconAssetCache.set(config.name, assets);
  return assets;
}

export default function EquipmentFlow({
  direction = "horizontal",
  onReady,
}: {
  direction?: "horizontal" | "diagonal";
  onReady?: () => void;
}) {
  const mount = useRef<HTMLDivElement>(null);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    const element = mount.current;
    if (!element) return;

    const { quality, isMobile, isTablet, logicalCores, deviceMemory } = getRenderProfile();
    const isResourceLimited = quality !== "high";
    // 装飾背景なのでMSAAは無効化し、描画ピクセル数に予算を設けてフィルレートを抑える
    const basePixelRatio = Math.min(
      window.devicePixelRatio || 1,
      quality === "low" ? 1 : quality === "balanced" ? 1.5 : 2,
    );
    const pixelBudget =
      quality === "low" ? 1_200_000 : quality === "balanced" ? 2_200_000 : 4_000_000;
    const frameRateLimit = quality === "low" ? 24 : quality === "balanced" ? 30 : 60;
    element.dataset.renderQuality = quality;
    element.dataset.logicalCores = String(logicalCores);
    element.dataset.deviceMemory = deviceMemory === undefined ? "unknown" : String(deviceMemory);
    element.dataset.tablet = String(isTablet);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-4, 4, 2, -2, 0.1, 30);
    camera.position.z = 10;
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: isResourceLimited ? "low-power" : "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    element.appendChild(renderer.domElement);

    // 負荷に応じて内部解像度を上下させる (下げっぱなしにすると輪郭がガタつくため戻す処理も持つ)
    let canvasPixelRatio = basePixelRatio;
    let adaptiveScale = 1;
    let perfWindowStart = 0;
    let perfWindowFrames = 0;
    let perfWindows = 0;
    let bestFps = 0;
    let slowWindows = 0;
    let fastWindows = 0;
    // 一度下げた解像度を何度も上げ直すとチラつくため、失敗した水準は上限として記憶する
    let maxScale = 1;
    let triedUpFrom = -1;
    element.dataset.adaptiveScale = String(adaptiveScale);

    let leftEdge = -4;
    let rightEdge = 4;
    let trackSpan = 9.4;
    let travelOffset = 0;
    let lastScrollPosition = window.scrollY;
    let lastScrollTime = performance.now();
    let lastScrollEventTime = lastScrollTime;
    let targetScrollInfluence = 0;
    let scrollInfluence = 0;
    const lowQuality = quality === "low";
    const balancedQuality = quality === "balanced";
    const equipmentCount =
      direction === "diagonal"
        ? isMobile
          ? 12
          : lowQuality
            ? 20
            : balancedQuality
              ? 30
              : 88
        : isMobile
          ? 9
          : lowQuality
            ? 15
            : balancedQuality
              ? 20
              : 52;
    const appCount =
      direction === "diagonal"
        ? isMobile
          ? 12
          : lowQuality
            ? 4
            : balancedQuality
              ? 5
              : 14
        : isMobile
          ? 9
          : lowQuality
            ? 3
            : balancedQuality
              ? 4
              : 9;
    const count = equipmentCount + appCount;
    element.dataset.modelCount = String(count);
    element.dataset.frameRate = String(frameRateLimit);
    element.dataset.pixelRatioLimit = String(basePixelRatio);
    const diagonalColumns = isMobile ? 4 : lowQuality ? 5 : balancedQuality ? 6 : 12;
    const diagonalRows = Math.ceil(count / diagonalColumns);
    const appInterval = Math.max(2, Math.floor(count / appCount));
    const appOffset = Math.floor(appInterval / 2);
    let nextApp = 0;
    let nextEquipment = 0;

    // 機材モデルは種類ごとのInstancedMeshにまとめ、ドローコールを大幅に削る
    const assignments = Array.from({ length: count }, (_, index) => {
      const isApp = isMobile
        ? index % 2 === 1
        : index % appInterval === appOffset && nextApp < appCount;
      if (isApp) {
        nextApp += 1;
        return { isApp: true, kind: null, colorIndex: 0 };
      }
      const kind = equipmentKinds[nextEquipment % equipmentKinds.length];
      const colorIndex = nextEquipment % pinkPalette.length;
      nextEquipment += 1;
      return { isApp: false, kind, colorIndex };
    });

    const equipmentMaterial = getEquipmentMaterial("#ffffff");
    const instancedMeshes = new Map<EquipmentKind, THREE.InstancedMesh>();
    const kindTally = new Map<EquipmentKind, number>();
    for (const { kind } of assignments) {
      if (kind) kindTally.set(kind, (kindTally.get(kind) ?? 0) + 1);
    }
    kindTally.forEach((instances, kind) => {
      const mesh = new THREE.InstancedMesh(
        getEquipmentGeometry(kind),
        equipmentMaterial,
        instances,
      );
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      instancedMeshes.set(kind, mesh);
    });

    type FlowItem = {
      group?: THREE.Group;
      mesh?: THREE.InstancedMesh;
      instanceId: number;
      scale: number;
      positionY: number;
      positionZ: number;
      rotation: THREE.Euler;
      diagonalXPhase: number;
      diagonalYPhase: number;
      spin: THREE.Vector3;
    };

    const kindCursor = new Map<EquipmentKind, number>();
    const instanceColor = new THREE.Color();
    const items: FlowItem[] = Array.from({ length: count }, (_, index) => {
      const assignment = assignments[index];
      const baseScale = assignment.isApp
        ? 0.32 + Math.random() * 0.14
        : 0.18 + Math.random() * 0.14;
      const item: FlowItem = {
        instanceId: 0,
        scale: baseScale * (direction === "diagonal" && isMobile ? 0.8 : lowQuality ? 0.9 : 1),
        positionY:
          (assignment.isApp ? -1.05 : -1.25) + Math.random() * (assignment.isApp ? 2.1 : 2.5),
        positionZ: -0.8 + Math.random() * 1.6,
        rotation: new THREE.Euler(
          Math.random() * Math.PI * 2,
          Math.random() * Math.PI * 2,
          Math.random() * Math.PI * 2,
        ),
        diagonalXPhase: ((index % diagonalColumns) + 0.16 + Math.random() * 0.68) / diagonalColumns,
        diagonalYPhase:
          (Math.floor(index / diagonalColumns) + 0.16 + Math.random() * 0.68) / diagonalRows,
        spin: new THREE.Vector3(
          -1.1 + Math.random() * 2.2,
          -1.1 + Math.random() * 2.2,
          -0.8 + Math.random() * 1.6,
        ),
      };

      if (assignment.isApp) {
        const assets = getIconAssets(editingAppIcons[nextApp++ % editingAppIcons.length], renderer);
        const group = new THREE.Group();
        group.add(new THREE.Mesh(assets.bodyGeometry, assets.sideMaterial));
        group.add(new THREE.Mesh(assets.faceGeometry, assets.faceMaterial));
        group.scale.setScalar(item.scale);
        group.position.set(0, item.positionY, item.positionZ);
        group.rotation.copy(item.rotation);
        scene.add(group);
        item.group = group;
      } else {
        const mesh = instancedMeshes.get(assignment.kind!)!;
        const instanceId = kindCursor.get(assignment.kind!) ?? 0;
        kindCursor.set(assignment.kind!, instanceId + 1);
        mesh.setColorAt(instanceId, instanceColor.set(pinkPalette[assignment.colorIndex]));
        item.mesh = mesh;
        item.instanceId = instanceId;
      }
      return item;
    });
    instancedMeshes.forEach((mesh) => {
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    });

    const dummy = new THREE.Object3D();

    const applyItemTransform = (item: FlowItem, index: number) => {
      let x: number;
      let y = item.positionY;
      if (direction === "diagonal") {
        const travelProgress = travelOffset / trackSpan;
        const xProgress = (item.diagonalXPhase - travelProgress + 1) % 1;
        const yProgress = (item.diagonalYPhase + travelProgress + 1) % 1;
        x = leftEdge - 1 + xProgress * (rightEdge - leftEdge + 2);
        y = camera.bottom - 1 + yProgress * (camera.top - camera.bottom + 2);
      } else {
        const phase = ((index * trackSpan) / items.length + travelOffset) % trackSpan;
        x = rightEdge + 0.9 - phase;
      }

      if (item.group) {
        item.group.position.set(x, y, item.positionZ);
        item.group.rotation.copy(item.rotation);
      } else if (item.mesh) {
        dummy.position.set(x, y, item.positionZ);
        dummy.rotation.copy(item.rotation);
        dummy.scale.setScalar(item.scale);
        dummy.updateMatrix();
        item.mesh.setMatrixAt(item.instanceId, dummy.matrix);
      }
    };

    const flushInstancedMatrices = () => {
      instancedMeshes.forEach((mesh) => {
        mesh.instanceMatrix.needsUpdate = true;
      });
    };

    const resize = () => {
      const { width, height } = element.getBoundingClientRect();
      const cssPixels = Math.max(width * height, 1);
      canvasPixelRatio = Math.min(
        basePixelRatio,
        Math.max(0.6, Math.sqrt(pixelBudget / cssPixels)),
      );
      renderer.setPixelRatio(canvasPixelRatio * adaptiveScale);
      renderer.setSize(width, height, false);
      const vertical = direction === "diagonal" ? 3.2 : 2;
      const aspect = width / height;
      leftEdge = -vertical * aspect;
      rightEdge = vertical * aspect;
      camera.left = leftEdge;
      camera.right = rightEdge;
      camera.top = vertical;
      camera.bottom = -vertical;
      camera.updateProjectionMatrix();
      trackSpan = rightEdge - leftEdge + 1.8;
      items.forEach(applyItemTransform);
      flushInstancedMatrices();
    };
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(element);
    resize();

    let isNearViewport = false;
    const visibilityObserver = new IntersectionObserver(
      ([entry]) => {
        isNearViewport = entry.isIntersecting;
      },
      { rootMargin: "300px 0px" },
    );
    visibilityObserver.observe(element);

    const handleScroll = () => {
      if (direction !== "diagonal") return;

      const now = performance.now();
      const elapsed = Math.min(Math.max(now - lastScrollTime, 8), 80);
      const scrollPosition = window.scrollY;
      const velocity = ((scrollPosition - lastScrollPosition) / elapsed) * 1000;
      const velocityRatio = Math.min(Math.abs(velocity) / 1400, 1);

      if (velocity > 2) {
        targetScrollInfluence = 0.35 + velocityRatio * 3.4;
      } else if (velocity < -2) {
        targetScrollInfluence = -(1.05 + velocityRatio * 3.4);
      }

      lastScrollPosition = scrollPosition;
      lastScrollTime = now;
      lastScrollEventTime = now;
    };

    const scrollReactive = direction === "diagonal" && !isMobile && !isTablet;

    if (scrollReactive) {
      window.addEventListener("scroll", handleScroll, { passive: true });
    }

    const timer = new THREE.Timer();
    timer.connect(document);
    let frame = 0;
    let readyReported = false;
    let previousFrameTime = performance.now();
    let renderAccumulator = 0;
    const renderInterval = 1000 / frameRateLimit;
    const animate = (timestamp = performance.now()) => {
      frame = requestAnimationFrame(animate);

      const frameElapsed = Math.min(timestamp - previousFrameTime, 100);
      previousFrameTime = timestamp;

      if (!isNearViewport || document.visibilityState === "hidden") {
        renderAccumulator = 0;
        // 描画を止めている間の時間を計測に含めない
        perfWindowStart = 0;
        perfWindowFrames = 0;
        slowWindows = 0;
        fastWindows = 0;
        return;
      }

      renderAccumulator += frameElapsed;
      if (renderAccumulator < renderInterval) return;
      renderAccumulator %= renderInterval;

      timer.update(timestamp);
      const delta = Math.min(timer.getDelta(), 0.06);

      if (scrollReactive) {
        if (performance.now() - lastScrollEventTime > 90) {
          targetScrollInfluence += (0 - targetScrollInfluence) * Math.min(delta * 5.5, 1);
        }

        scrollInfluence += (targetScrollInfluence - scrollInfluence) * Math.min(delta * 10, 1);
      }

      const travelSpeed = 0.68 + scrollInfluence;
      travelOffset = (((travelOffset + delta * travelSpeed) % trackSpan) + trackSpan) % trackSpan;
      items.forEach((item, index) => {
        item.rotation.x += item.spin.x * delta;
        item.rotation.y += item.spin.y * delta;
        item.rotation.z += item.spin.z * delta;
        applyItemTransform(item, index);
      });
      flushInstancedMatrices();
      renderer.render(scene, camera);

      // 一定時間ごとの実測フレームレートで内部解像度を上下させる
      if (perfWindowStart === 0) perfWindowStart = timestamp;
      perfWindowFrames += 1;
      const perfElapsed = timestamp - perfWindowStart;
      if (perfElapsed >= 1500) {
        const measuredFps = (perfWindowFrames * 1000) / perfElapsed;
        perfWindowStart = timestamp;
        perfWindowFrames = 0;
        // スクロール中は一時的に重くなるため測定対象から外す
        if (performance.now() - lastScrollEventTime > 700) {
          perfWindows += 1;
          // ブラウザ側の上限 (非フォーカス時の抑制や低リフレッシュレート) を基準にする
          bestFps = Math.max(bestFps, measuredFps);
          const effectiveTarget = Math.min(frameRateLimit, bestFps * 0.95);
          // 起動直後はシェーダ準備など一時的な重さを含むため1区間は捨てる
          if (perfWindows > 1) {
            if (measuredFps < effectiveTarget * 0.72) {
              slowWindows += 1;
              fastWindows = 0;
            } else if (measuredFps > effectiveTarget * 0.9) {
              fastWindows += 1;
              slowWindows = 0;
            } else {
              slowWindows = 0;
              fastWindows = 0;
            }
            if (slowWindows >= 2 && adaptiveScale > 0.55) {
              // 直前に上げた水準で重くなったなら、その水準まで戻して上限にする
              if (triedUpFrom >= 0) {
                maxScale = Math.min(maxScale, triedUpFrom);
                adaptiveScale = triedUpFrom;
                triedUpFrom = -1;
              } else {
                adaptiveScale = Math.max(0.55, adaptiveScale - 0.12);
              }
              renderer.setPixelRatio(canvasPixelRatio * adaptiveScale);
              slowWindows = 0;
            } else if (fastWindows >= 2 && adaptiveScale < maxScale) {
              const nextScale = Math.min(maxScale, adaptiveScale + 0.15);
              if (nextScale > adaptiveScale) {
                triedUpFrom = adaptiveScale;
                adaptiveScale = nextScale;
                renderer.setPixelRatio(canvasPixelRatio * adaptiveScale);
              }
              fastWindows = 0;
            } else if (fastWindows >= 4 && triedUpFrom >= 0) {
              // 上げた水準のまま安定したので確定する
              triedUpFrom = -1;
              fastWindows = 0;
            }
            element.dataset.adaptiveScale = String(adaptiveScale);
          }
        }
      }

      if (!readyReported) {
        readyReported = true;
        onReadyRef.current?.();
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(frame);
      timer.dispose();
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      window.removeEventListener("scroll", handleScroll);
      renderer.dispose();
      instancedMeshes.forEach((mesh) => mesh.dispose());
      // ジオメトリ・マテリアル・テクスチャはモジュールキャッシュで全インスタンス共有のため破棄しない
      element.replaceChildren();
    };
  }, [direction]);

  return (
    <div
      className={`home__equipment-flow home__equipment-flow--${direction}`}
      ref={mount}
      aria-hidden="true"
    />
  );
}
