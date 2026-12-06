"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { nextYaw } from "./rotation";
import styles from "./cubicon-preview.module.css";

type Puzzle = {
  sessionId: string;
  heading: string;
  description: string;
  screen: string;
  image: string;
  rotationDirection?: string;
  completed?: boolean;
};

const TILT = 0.16; // slight downward tilt so the cube reads as 3D, not a flat card

// The "preview_" prefix pins /api/cubicon-preview-data to its sample set, so this never writes live sessions.
async function loadSamplePuzzles(): Promise<Puzzle[]> {
  const puzzles: Puzzle[] = [];
  let sessionId = "preview_start";
  for (let i = 0; i < 12; i++) {
    const res = await fetch("/api/cubicon-preview-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const p: Puzzle = await res.json();
    if (p.completed) break;
    puzzles.push(p);
    sessionId = p.sessionId;
  }
  return puzzles;
}

export default function CubiconPreviewPage() {
  const [view, setView] = useState<"cube" | "end">("cube");
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [index, setIndex] = useState(0);
  const [cubeReady, setCubeReady] = useState(false);
  const [error, setError] = useState("");

  const stageRef = useRef<HTMLDivElement>(null);
  const facesRef = useRef<Map<string, THREE.MeshStandardMaterial> | null>(null);
  const currentRef = useRef<Puzzle | null>(null);
  const textures = useRef(new Map<string, Promise<THREE.Texture>>());
  const motion = useRef({ yaw: 0, target: 0, dragYaw: 0, dragPitch: 0, dragging: false, x: 0, y: 0 });

  useEffect(() => {
    loadSamplePuzzles()
      .then((list) => (list.length ? setPuzzles(list) : setError("No sample puzzles came back.")))
      .catch(() => setError("Couldn't load the sample puzzles."));
  }, []);

  // Three.js scene: mounted once; React only moves `motion.target` and swaps face textures.
  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    const loadedTextures = textures.current;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const pivot = new THREE.Group();
    scene.add(pivot);

    new GLTFLoader().load(
      "/cubicon-app/Cubicon9.glb",
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        model.position.sub(box.getCenter(new THREE.Vector3()));
        pivot.scale.setScalar(2.2 / box.getSize(new THREE.Vector3()).length());
        pivot.add(model);
        const faces = new Map<string, THREE.MeshStandardMaterial>();
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          for (const m of [mesh.material].flat()) {
            if (m.name.startsWith("Active_")) faces.set(m.name, m as THREE.MeshStandardMaterial);
          }
        });
        facesRef.current = faces;
        setCubeReady(true);
      },
      undefined,
      () => !disposed && setError("Couldn't load the 3D cube."),
    );

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = host;
      if (!w || !h) return; // hidden while the end page is showing
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Frame the cube's real silhouette (~0.6 even on diagonal spins), not its 1.1 bounding sphere,
      // so it fills the stage's narrower axis (~1.5x larger than the old 0.99 fit).
      camera.position.z = 0.66 / (Math.tan(THREE.MathUtils.degToRad(15)) * Math.min(1, camera.aspect));
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tick = () => {
      const m = motion.current;
      m.yaw += (m.target - m.yaw) * (reduceMotion ? 1 : 0.07);
      if (!m.dragging) {
        const spring = reduceMotion ? 0 : 0.9; // let go and the cube settles back on the puzzle face
        m.dragYaw *= spring;
        m.dragPitch *= spring;
      }
      pivot.rotation.set(TILT + m.dragPitch, m.yaw + m.dragYaw, 0);
      if (host.clientWidth) renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    tick();

    const canvas = renderer.domElement;
    const down = (e: PointerEvent) => {
      Object.assign(motion.current, { dragging: true, x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const m = motion.current;
      if (!m.dragging) return;
      m.dragYaw += (e.clientX - m.x) * 0.01;
      m.dragPitch = THREE.MathUtils.clamp(m.dragPitch + (e.clientY - m.y) * 0.01, -1.2, 1.2);
      m.x = e.clientX;
      m.y = e.clientY;
    };
    const up = () => (motion.current.dragging = false);
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      loadedTextures.forEach((t) => t.then((tex) => tex.dispose()));
      loadedTextures.clear();
      facesRef.current = null;
      env.dispose();
      room.dispose();
      pmrem.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  const showPuzzle = useCallback((p: Puzzle, reverse: boolean) => {
    const faces = facesRef.current;
    if (!faces) return;
    currentRef.current = p;
    const dir = reverse ? (p.rotationDirection === "left" ? "right" : "left") : p.rotationDirection;
    motion.current.target = nextYaw(motion.current.target, p.screen, dir);

    let tex = textures.current.get(p.image);
    if (!tex) {
      tex = new THREE.TextureLoader().loadAsync(p.image).then((t) => {
        t.flipY = false; // glTF UV convention
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      });
      textures.current.set(p.image, tex);
    }
    tex.then((t) => {
      const mat = faces.get(p.screen);
      if (!mat || currentRef.current !== p) return; // a later click already moved on
      mat.map = t;
      mat.color.set(0xffffff);
      mat.needsUpdate = true;
    }).catch(() => setError(`Couldn't load the image for ${p.heading}.`));
  }, []);

  // First puzzle spins in once both the model and the sample data are ready.
  useEffect(() => {
    if (cubeReady && puzzles[0]) showPuzzle(puzzles[0], false);
  }, [cubeReady, puzzles, showPuzzle]);

  const goTo = (i: number) => {
    if (!puzzles[i] || i === index) return;
    showPuzzle(puzzles[i], i < index);
    setIndex(i);
  };

  const restart = () => {
    setView("cube");
    goTo(0);
  };

  const puzzle = puzzles[index];
  const isLast = index === puzzles.length - 1;

  return (
    <main className={styles.page}>
      <header className={styles.topbar}>
        <p className={styles.note}>
          <strong>Stakeholder preview · rotation only.</strong>{" "}
          Click-to-solve will be enabled after Robert&apos;s
          sign-off.
        </p>
        <nav className={styles.tabs} aria-label="Preview views">
          <button type="button" className={styles.tab} aria-pressed={view === "cube"} onClick={() => setView("cube")}>
            Cube Rotation
          </button>
          <button type="button" className={styles.tab} aria-pressed={view === "end"} onClick={() => setView("end")}>
            Preview End Page
          </button>
        </nav>
      </header>

      <section className={styles.cubeView} hidden={view !== "cube"} aria-label="Sample puzzles">
        <div className={styles.prompt} aria-live="polite">
          <h1>{puzzle?.heading ?? "Loading puzzles…"}</h1>
          {puzzle && <p>{puzzle.description}</p>}
        </div>

        <div className={styles.stage} ref={stageRef}>
          {(!cubeReady || error) && (
            <p className={styles.status} role={error ? "alert" : "status"}>
              {error || "Loading cube…"}
            </p>
          )}
          {cubeReady && !error && <p className={styles.hint}>Drag to spin the cube</p>}
        </div>

        <div className={styles.controls}>
          <button type="button" className={styles.ghostBtn} onClick={() => goTo(index - 1)} disabled={index === 0}>
            ← Previous
          </button>
          <ol className={styles.dots}>
            {puzzles.map((p, i) => (
              <li key={p.sessionId}>
                <button
                  type="button"
                  className={styles.dot}
                  aria-label={`Go to ${p.heading}`}
                  aria-current={i === index ? "step" : undefined}
                  onClick={() => goTo(i)}
                />
              </li>
            ))}
          </ol>
          <button
            type="button"
            className={styles.goldBtn}
            disabled={!puzzle}
            onClick={() => (isLast ? setView("end") : goTo(index + 1))}
          >
            {isLast ? "Finish" : "Next Puzzle →"}
          </button>
        </div>
      </section>

      <section className={styles.endView} hidden={view !== "end"} aria-label="End page preview">
        <div className={styles.endInner}>
          <Image
            className={styles.endArt}
            src="/cubicon-app/arts/ballon.webp"
            alt="Left: a survey bot pops balloons labeled Confidence, Data and Incentives. Right: Cubitron, a blue robot protector, zaps the bot and keeps every balloon safe."
            width={651}
            height={460}
            sizes="(min-width: 900px) 60vw, 100vw"
            priority
          />
          {/* No pass/fail copy here: Yousuf owns the completion messages on the live /cubicon flow. */}
          <div className={styles.endCopy}>
            <button type="button" className={styles.goldBtn} onClick={restart}>
              Run the Puzzles Again
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
