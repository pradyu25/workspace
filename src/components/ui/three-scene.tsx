"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface ThreeSceneProps {
  variant?: "hero" | "ambient";
  className?: string;
}

function getThemePalette(isDark: boolean) {
  if (isDark) {
    return {
      node: 0xcbd5e1,
      accent: 0xff2a54,
      secondary: 0x64748b,
      wireOpacity: 0.16,
      ringOpacity: 0.24,
      nodeOpacity: 0.55,
    };
  }
  return {
    node: 0x334155,
    accent: 0xeab308,
    secondary: 0x64748b,
    wireOpacity: 0.11,
    ringOpacity: 0.18,
    nodeOpacity: 0.34,
  };
}

/**
 * Lightweight, theme-reactive Three.js 3D scene.
 * Dynamically imports `three` on the client so SSR never touches WebGL.
 * Automatically disposes GPU resources on unmount and respects reduced motion.
 */
export function ThreeScene({ variant = "ambient", className }: ThreeSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let disposed = false;
    let rafId = 0;
    let cleanupFns: Array<() => void> = [];

    (async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        return;
      }
      if (disposed) return;

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: variant === "hero",
          alpha: true,
          powerPreference: "low-power",
        });
      } catch {
        // WebGL unavailable in headless/software environments
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.setAttribute("aria-hidden", "true");
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        variant === "hero" ? 48 : 55,
        Math.max(0.1, width / Math.max(1, height)),
        0.1,
        100
      );
      camera.position.z = variant === "hero" ? 6.2 : 8.5;

      const rootGroup = new THREE.Group();
      scene.add(rootGroup);

      const isDarkNow = () => document.documentElement.classList.contains("dark");
      let palette = getThemePalette(isDarkNow());

      // 1) Floating particle constellation
      const particleCount = variant === "hero" ? 110 : 75;
      const positions = new Float32Array(particleCount * 3);
      const colors = new Float32Array(particleCount * 3);
      const spreadX = variant === "hero" ? 11 : 18;
      const spreadY = variant === "hero" ? 7.5 : 12;
      const spreadZ = variant === "hero" ? 6 : 8;

      const seedColorNode = new THREE.Color(palette.node);
      const seedColorAccent = new THREE.Color(palette.accent);

      for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * spreadX;
        positions[i * 3 + 1] = (Math.random() - 0.5) * spreadY;
        positions[i * 3 + 2] = (Math.random() - 0.5) * spreadZ;
        const c = i % 7 === 0 ? seedColorAccent : seedColorNode;
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }

      const particleGeo = new THREE.BufferGeometry();
      particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      particleGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

      const particleMat = new THREE.PointsMaterial({
        size: variant === "hero" ? 0.065 : 0.055,
        vertexColors: true,
        transparent: true,
        opacity: palette.nodeOpacity,
        depthWrite: false,
      });
      const particles = new THREE.Points(particleGeo, particleMat);
      rootGroup.add(particles);

      // 2) Geometric wireframe polyhedron core
      const icoGeo = new THREE.IcosahedronGeometry(variant === "hero" ? 1.85 : 2.5, variant === "hero" ? 1 : 0);
      const wireGeo = new THREE.WireframeGeometry(icoGeo);
      const wireMat = new THREE.LineBasicMaterial({
        color: palette.secondary,
        transparent: true,
        opacity: palette.wireOpacity,
      });
      const wireframe = new THREE.LineSegments(wireGeo, wireMat);
      if (variant === "ambient") {
        wireframe.position.set(3.2, -0.4, -2.5);
      }
      rootGroup.add(wireframe);

      // 3) Orbital precision ring
      const torusGeo = new THREE.TorusGeometry(variant === "hero" ? 2.65 : 3.5, 0.012, 8, 96);
      const torusMat = new THREE.MeshBasicMaterial({
        color: palette.accent,
        transparent: true,
        opacity: palette.ringOpacity,
      });
      const torus = new THREE.Mesh(torusGeo, torusMat);
      torus.rotation.x = Math.PI * 0.36;
      torus.rotation.y = Math.PI * 0.12;
      if (variant === "ambient") {
        torus.position.set(3.2, -0.4, -2.5);
      }
      rootGroup.add(torus);

      // 4) Secondary counter-orbit ring (hero only for extra depth)
      let outerTorus: import("three").Mesh | null = null;
      let outerTorusGeo: import("three").TorusGeometry | null = null;
      let outerTorusMat: import("three").MeshBasicMaterial | null = null;
      if (variant === "hero") {
        outerTorusGeo = new THREE.TorusGeometry(3.25, 0.008, 8, 120);
        outerTorusMat = new THREE.MeshBasicMaterial({
          color: palette.node,
          transparent: true,
          opacity: palette.wireOpacity * 0.9,
        });
        outerTorus = new THREE.Mesh(outerTorusGeo, outerTorusMat);
        outerTorus.rotation.x = -Math.PI * 0.28;
        outerTorus.rotation.z = Math.PI * 0.18;
        rootGroup.add(outerTorus);
      }

      // Live theme reactivity via MutationObserver
      const applyTheme = () => {
        palette = getThemePalette(isDarkNow());
        wireMat.color.setHex(palette.secondary);
        wireMat.opacity = palette.wireOpacity;
        torusMat.color.setHex(palette.accent);
        torusMat.opacity = palette.ringOpacity;
        particleMat.opacity = palette.nodeOpacity;
        if (outerTorusMat) {
          outerTorusMat.color.setHex(palette.node);
          outerTorusMat.opacity = palette.wireOpacity * 0.9;
        }
        const nc = new THREE.Color(palette.node);
        const ac = new THREE.Color(palette.accent);
        const colorAttr = particleGeo.getAttribute("color") as import("three").BufferAttribute;
        for (let i = 0; i < particleCount; i++) {
          const c = i % 7 === 0 ? ac : nc;
          colorAttr.setXYZ(i, c.r, c.g, c.b);
        }
        colorAttr.needsUpdate = true;
        if (prefersReduced) renderer.render(scene, camera);
      };

      const themeObserver = new MutationObserver(applyTheme);
      themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

      // Smooth mouse parallax
      const targetRot = { x: 0, y: 0 };
      const onPointerMove = (e: PointerEvent) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        targetRot.y = nx * (variant === "hero" ? 0.22 : 0.09);
        targetRot.x = ny * (variant === "hero" ? 0.16 : 0.06);
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      const resizeObserver = new ResizeObserver(() => {
        if (disposed) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = Math.max(0.1, w / Math.max(1, h));
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        if (prefersReduced) renderer.render(scene, camera);
      });
      resizeObserver.observe(container);

      // Render loop
      const clock = new THREE.Clock();
      const renderFrame = () => {
        if (disposed) return;
        const t = clock.getElapsedTime();
        particles.rotation.y = t * (variant === "hero" ? 0.032 : 0.015);
        particles.rotation.x = Math.sin(t * 0.18) * 0.04;

        wireframe.rotation.y = t * (variant === "hero" ? 0.085 : 0.035);
        wireframe.rotation.x = t * (variant === "hero" ? 0.05 : 0.02);

        torus.rotation.z = t * (variant === "hero" ? 0.12 : 0.05);
        if (outerTorus) {
          outerTorus.rotation.y = -t * 0.07;
        }

        // Ease root group toward pointer
        rootGroup.rotation.x += (targetRot.x - rootGroup.rotation.x) * 0.035;
        rootGroup.rotation.y += (targetRot.y - rootGroup.rotation.y) * 0.035;

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(renderFrame);
      };

      if (prefersReduced) {
        renderer.render(scene, camera);
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }

      cleanupFns = [
        () => cancelAnimationFrame(rafId),
        () => window.removeEventListener("pointermove", onPointerMove),
        () => resizeObserver.disconnect(),
        () => themeObserver.disconnect(),
        () => {
          particleGeo.dispose();
          particleMat.dispose();
          icoGeo.dispose();
          wireGeo.dispose();
          wireMat.dispose();
          torusGeo.dispose();
          torusMat.dispose();
          outerTorusGeo?.dispose();
          outerTorusMat?.dispose();
          renderer.dispose();
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        },
      ];
    })();

    return () => {
      disposed = true;
      for (const fn of cleanupFns) fn();
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn("pointer-events-none select-none overflow-hidden", className)}
    />
  );
}
