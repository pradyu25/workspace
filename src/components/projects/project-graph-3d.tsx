"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface GraphProjectNode {
  id: string;
  name: string;
  project_code: string | null;
  status: string;
  progress_percent: number;
}

interface ProjectGraph3DProps {
  projects: GraphProjectNode[];
  className?: string;
}

export function ProjectGraph3D({ projects, className }: ProjectGraph3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [hovered, setHovered] = useState<GraphProjectNode | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || projects.length === 0) return;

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

      const width = container.clientWidth || 720;
      const height = container.clientHeight || 420;
      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        return;
      }

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.display = "block";
      renderer.domElement.style.cursor = "grab";
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(45, width / Math.max(1, height), 0.1, 100);
      camera.position.z = 9;

      const group = new THREE.Group();
      scene.add(group);

      const isDark = document.documentElement.classList.contains("dark");
      const accentColor = isDark ? 0xff2a54 : 0xeab308;
      const nodeColor = isDark ? 0xe2e8f0 : 0x1e293b;
      const edgeColor = isDark ? 0x475569 : 0x94a3b8;

      // Central hub node (Organisation Core)
      const hubGeo = new THREE.IcosahedronGeometry(0.62, 1);
      const hubMat = new THREE.MeshBasicMaterial({
        color: accentColor,
        wireframe: true,
        transparent: true,
        opacity: 0.78,
      });
      const hubMesh = new THREE.Mesh(hubGeo, hubMat);
      group.add(hubMesh);

      // Orbiting project nodes on a Fibonacci-like sphere
      const nodeMeshes: Array<import("three").Mesh & { userData: { project: GraphProjectNode } }> = [];
      const disposables: Array<{ dispose: () => void }> = [hubGeo, hubMat];

      const radius = 3.2;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      projects.forEach((project, idx) => {
        const y = projects.length === 1 ? 0 : 1 - (idx / Math.max(1, projects.length - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * idx;
        const px = Math.cos(theta) * r * radius;
        const py = y * (radius * 0.68);
        const pz = Math.sin(theta) * r * radius;

        const size = 0.22 + (Math.min(100, Number(project.progress_percent ?? 0)) / 100) * 0.22;
        const geo = new THREE.SphereGeometry(size, 20, 20);
        const mat = new THREE.MeshBasicMaterial({
          color: project.status === "active" ? accentColor : nodeColor,
          transparent: true,
          opacity: project.status === "active" ? 0.92 : 0.72,
        });
        const mesh = new THREE.Mesh(geo, mat) as unknown as import("three").Mesh & {
          userData: { project: GraphProjectNode };
        };
        mesh.position.set(px, py, pz);
        mesh.userData = { project };
        group.add(mesh);
        nodeMeshes.push(mesh);
        disposables.push(geo, mat);

        // Edge from hub to project node
        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(px, py, pz),
        ]);
        const lineMat = new THREE.LineBasicMaterial({
          color: edgeColor,
          transparent: true,
          opacity: 0.4,
        });
        group.add(new THREE.Line(lineGeo, lineMat));
        disposables.push(lineGeo, lineMat);
      });

      // Subtle outer orbital guide ring
      const ringGeo = new THREE.TorusGeometry(radius + 0.5, 0.01, 8, 96);
      const ringMat = new THREE.MeshBasicMaterial({
        color: edgeColor,
        transparent: true,
        opacity: 0.22,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI * 0.42;
      group.add(ring);
      disposables.push(ringGeo, ringMat);

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2(-99, -99);
      let currentHover: GraphProjectNode | null = null;
      const targetRot = { x: 0.15, y: 0 };

      const onPointerMove = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        targetRot.y = pointer.x * 0.55;
        targetRot.x = -pointer.y * 0.35;

        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(nodeMeshes, false);
        if (hits.length > 0) {
          const proj = (hits[0].object.userData as { project: GraphProjectNode }).project;
          if (currentHover?.id !== proj.id) {
            currentHover = proj;
            setHovered(proj);
            renderer.domElement.style.cursor = "pointer";
          }
        } else if (currentHover !== null) {
          currentHover = null;
          setHovered(null);
          renderer.domElement.style.cursor = "grab";
        }
      };

      const onClick = () => {
        if (currentHover) {
          router.push(`/projects/${currentHover.id}`);
        }
      };

      renderer.domElement.addEventListener("pointermove", onPointerMove);
      renderer.domElement.addEventListener("click", onClick);

      const resizeObserver = new ResizeObserver(() => {
        if (disposed) return;
        const w = container.clientWidth || 720;
        const h = container.clientHeight || 420;
        camera.aspect = w / Math.max(1, h);
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
      resizeObserver.observe(container);

      const clock = new THREE.Clock();
      const animate = () => {
        if (disposed) return;
        const t = clock.getElapsedTime();
        hubMesh.rotation.y = t * 0.32;
        hubMesh.rotation.x = t * 0.2;
        group.rotation.y += (t * 0.08 + targetRot.y - group.rotation.y) * 0.03;
        group.rotation.x += (targetRot.x - group.rotation.x) * 0.03;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animate);
      };
      rafId = requestAnimationFrame(animate);

      cleanupFns = [
        () => cancelAnimationFrame(rafId),
        () => resizeObserver.disconnect(),
        () => renderer.domElement.removeEventListener("pointermove", onPointerMove),
        () => renderer.domElement.removeEventListener("click", onClick),
        () => {
          for (const d of disposables) d.dispose();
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
  }, [projects, router]);

  return (
    <div className={cn("glass-card relative h-[420px] w-full overflow-hidden rounded-2xl", className)}>
      <div ref={containerRef} className="h-full w-full" />
      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2">
        <span className="live-dot" />
        <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-subtle)]">
          3D Project Constellation · Click any node to open
        </span>
      </div>
      {hovered && (
        <div className="glass-elevated pointer-events-none absolute bottom-4 left-4 rounded-xl px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-[var(--text-subtle)]">
              {hovered.project_code ?? "PRJ"}
            </span>
            <Badge tone="neutral">{hovered.status.replace(/_/g, " ")}</Badge>
          </div>
          <p className="mt-1 font-semibold text-[var(--text-main)]">{hovered.name}</p>
          <p className="mt-0.5 font-mono text-[10px] text-[var(--primary-ink)]">
            {Math.round(Number(hovered.progress_percent ?? 0))}% complete · Click to enter →
          </p>
        </div>
      )}
    </div>
  );
}
