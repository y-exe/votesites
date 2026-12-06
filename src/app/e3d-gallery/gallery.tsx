"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { editingAppIcons } from "../equipment-data";
import {
  equipmentKinds,
  getEquipmentGeometry,
  getEquipmentMaterial,
  getIconAssets,
  type EquipmentKind,
} from "../equipment-flow";

const kindLabels: Record<EquipmentKind, string> = {
  cursor: "カーソル",
  microphone: "マイク",
  monitor: "モニター",
  keyboard: "キーボード",
  square: "正方形",
  cube: "完全な正方形",
  circle: "薄い丸",
  sparkle: "きらきら",
};

const pinkPalette = ["#ffefee", "#fc7f81"];

const SHOT_SIZE = 300;

type Card = {
  key: string;
  label: string;
  sub: string;
  quarterUrl: string;
  frontUrl: string;
};

function countTriangles(object: THREE.Object3D): number {
  let triangles = 0;
  object.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const geometry = node.geometry;
    const vertices = geometry.index
      ? geometry.index.count
      : geometry.getAttribute("position").count;
    triangles += vertices / 3;
  });
  return triangles;
}

function loadTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, resolve, undefined, reject);
  });
}

export default function Gallery() {
  const [cards, setCards] = useState<Card[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(SHOT_SIZE, SHOT_SIZE);
      renderer.setClearColor(0x000000, 0);

      // 本番と同じ描画結果にするため、機材モデルは equipment-flow と
      // 同じジオメトリ・マテリアルのキャッシュを共有する
      const takeShot = (object: THREE.Object3D, rx: number, ry: number) => {
        object.rotation.set(rx, ry, 0);
        const scene = new THREE.Scene();
        scene.add(object);
        const sphere = new THREE.Box3()
          .setFromObject(object)
          .getBoundingSphere(new THREE.Sphere());
        const half = sphere.radius * 1.15;
        const camera = new THREE.OrthographicCamera(
          -half,
          half,
          half,
          -half,
          0.1,
          100,
        );
        camera.position.copy(sphere.center);
        camera.position.z += 30;
        camera.lookAt(sphere.center);
        renderer.render(scene, camera);
        const url = renderer.domElement.toDataURL();
        scene.remove(object);
        return url;
      };

      const buildEquipment = (kind: EquipmentKind, colorIndex: number) => {
        return new THREE.Mesh(
          getEquipmentGeometry(kind),
          getEquipmentMaterial(pinkPalette[colorIndex]),
        );
      };

      const buildIcon = (config: (typeof editingAppIcons)[number]) => {
        const assets = getIconAssets(config, renderer);
        const group = new THREE.Group();
        group.add(new THREE.Mesh(assets.bodyGeometry, assets.sideMaterial));
        group.add(new THREE.Mesh(assets.faceGeometry, assets.faceMaterial));
        return { group, assets };
      };

      try {
        const built: Card[] = [];
        // 高品質設定の機材88体を種類数で割った大まかな使用数
        const perKindMin = Math.floor(88 / equipmentKinds.length);
        const perKindMax = Math.ceil(88 / equipmentKinds.length);

        for (const kind of equipmentKinds) {
          for (const colorIndex of [0, 1]) {
            if (cancelled) return;
            const object = buildEquipment(kind, colorIndex);
            built.push({
              key: `equipment-${kind}-${colorIndex}`,
              label: `${kindLabels[kind]} (${pinkPalette[colorIndex]})`,
              sub: `三角面 ${countTriangles(object)} ・高品質時 約${perKindMin}〜${perKindMax}体使用`,
              quarterUrl: takeShot(object, 0.42, -0.55),
              frontUrl: takeShot(object, 0, 0),
            });
          }
        }

        for (const config of editingAppIcons) {
          if (cancelled) return;
          const { group, assets } = buildIcon(config);
          // スナップショット用に読み込み完了済みテクスチャへ差し替え
          const texture = await loadTexture(config.image);
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.anisotropy = Math.min(
            renderer.capabilities.getMaxAnisotropy(),
            4,
          );
          assets.faceMaterial.map = texture;
          const image = texture.image as { width: number; height: number };
          const triangles = countTriangles(group);
          built.push({
            key: `icon-${config.name}`,
            label: config.name,
            sub: `三角面 ${triangles} ・テクスチャ ${image.width}×${image.height} ・高品質時 約1〜2枚使用`,
            quarterUrl: takeShot(group, 0.32, -0.5),
            frontUrl: takeShot(group, 0, 0),
          });
        }

        if (!cancelled) setCards(built);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "描画に失敗しました");
        }
      } finally {
        renderer.dispose();
      }
    };

    void render();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main
      style={{
        minHeight: "100vh",
        padding: "clamp(1.25rem, 4vw, 3rem)",
        background: "#17171b",
        color: "#e8e8ec",
      }}
    >
      <h1 style={{ fontSize: "1.6rem", margin: "0 0 0.5rem" }}>
        3D装飾 現状一覧（仮ページ）
      </h1>
      <p style={{ margin: "0 0 2rem", color: "#9a9aa2", lineHeight: 1.7 }}>
        本番のホームで使用中の3Dモデル。左: 斜めから見た図 / 右: 正面。
        本番では機材モデルとロゴが混在して流れています
        (高品質設定: 機材88体 + ロゴ14枚、描画ピクセル予算400万)。
      </p>

      {error ? <p style={{ color: "#ff8080" }}>{error}</p> : null}
      {cards.length === 0 && !error ? <p>レンダリング中…</p> : null}

      <h2 style={{ fontSize: "1.15rem", margin: "0 0 0.75rem" }}>
        機材モデル（ピンク2色を交互に使用）
      </h2>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
          gap: "1rem",
          marginBottom: "2.5rem",
        }}
      >
        {cards
          .filter((card) => card.key.startsWith("equipment-"))
          .map((card) => (
            <CardView key={card.key} card={card} />
          ))}
      </div>

      <h2 style={{ fontSize: "1.15rem", margin: "0 0 0.75rem" }}>
        編集ソフト ロゴタイル
      </h2>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
          gap: "1rem",
        }}
      >
        {cards
          .filter((card) => card.key.startsWith("icon-"))
          .map((card) => (
            <CardView key={card.key} card={card} />
          ))}
      </div>
    </main>
  );
}

function CardView({ card }: { card: Card }) {
  return (
    <figure
      style={{
        margin: 0,
        padding: "0.75rem",
        borderRadius: "0.75rem",
        background: "#232329",
        display: "grid",
        gap: "0.5rem",
      }}
    >
      <div style={{ display: "flex", gap: "0.5rem" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.quarterUrl}
          alt={`${card.label} 斜めから見た図`}
          width={SHOT_SIZE / 2}
          height={SHOT_SIZE / 2}
          style={{ borderRadius: "0.5rem", background: "#2c2c33" }}
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.frontUrl}
          alt={`${card.label} 正面`}
          width={SHOT_SIZE / 2}
          height={SHOT_SIZE / 2}
          style={{ borderRadius: "0.5rem", background: "#2c2c33" }}
        />
      </div>
      <figcaption style={{ fontSize: "0.9rem", lineHeight: 1.5 }}>
        {card.label}
        <br />
        <small style={{ color: "#8f8f98" }}>{card.sub}</small>
      </figcaption>
    </figure>
  );
}
