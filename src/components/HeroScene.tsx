"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Interactive 3D "neural globe": nodes on a sphere, linked to their neighbours, with signal pulses,
 * orbit rings and an inner core. three.js is loaded on the client only, after first paint.
 * Pauses off-screen, follows the pointer, and renders a still frame for reduced motion.
 */
export function HeroScene({ className = "" }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      if (disposed) return;
      const canvasTest = document.createElement("canvas");
      if (!canvasTest.getContext("webgl2") && !canvasTest.getContext("webgl")) return;

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const small = window.matchMedia("(max-width: 767px)").matches;
      const width = () => node.clientWidth || 1;
      const height = () => node.clientHeight || 1;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, small ? 1.5 : 1.75));
      renderer.setSize(width(), height());
      renderer.setClearColor(0x000000, 0);
      node.appendChild(renderer.domElement);
      renderer.domElement.setAttribute("aria-hidden", "true");

      const scene = new THREE.Scene();
      scene.fog = new THREE.Fog(0x040709, 6, 13);
      const camera = new THREE.PerspectiveCamera(45, width() / height(), 0.1, 100);
      camera.position.set(0, 0, small ? 8.2 : 7.2);

      const globe = new THREE.Group();
      scene.add(globe);

      // Nodes spread evenly on a sphere (Fibonacci lattice) with a little jitter.
      const count = small ? 150 : 260;
      const radius = 2.4;
      const points: InstanceType<typeof THREE.Vector3>[] = [];
      const golden = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < count; i += 1) {
        const y = 1 - (i / (count - 1)) * 2;
        const r = Math.sqrt(1 - y * y);
        const theta = golden * i;
        const jitter = 1 + (Math.random() - 0.5) * 0.08;
        points.push(new THREE.Vector3(Math.cos(theta) * r * radius * jitter, y * radius * jitter, Math.sin(theta) * r * radius * jitter));
      }

      const lime = new THREE.Color("#c8f04a");
      const cyan = new THREE.Color("#38e2d6");
      const violet = new THREE.Color("#967cff");

      const nodePositions = new Float32Array(count * 3);
      const nodeColors = new Float32Array(count * 3);
      points.forEach((point, i) => {
        nodePositions.set([point.x, point.y, point.z], i * 3);
        const mix = (point.y / radius + 1) / 2;
        const color = cyan.clone().lerp(i % 7 === 0 ? lime : violet, i % 7 === 0 ? 1 : mix * 0.7);
        nodeColors.set([color.r, color.g, color.b], i * 3);
      });
      const nodeGeometry = new THREE.BufferGeometry();
      nodeGeometry.setAttribute("position", new THREE.BufferAttribute(nodePositions, 3));
      nodeGeometry.setAttribute("color", new THREE.BufferAttribute(nodeColors, 3));

      // Soft round sprite for nodes.
      const sprite = document.createElement("canvas");
      sprite.width = sprite.height = 64;
      const ctx = sprite.getContext("2d")!;
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.25, "rgba(255,255,255,0.85)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
      const dotTexture = new THREE.CanvasTexture(sprite);

      const nodeMaterial = new THREE.PointsMaterial({
        size: small ? 0.12 : 0.11,
        map: dotTexture,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      globe.add(new THREE.Points(nodeGeometry, nodeMaterial));

      // Links between near neighbours.
      const linkPairs: [number, number][] = [];
      const maxDistance = radius * 0.42;
      for (let i = 0; i < count; i += 1) {
        let links = 0;
        for (let j = i + 1; j < count && links < 3; j += 1) {
          if (points[i].distanceTo(points[j]) < maxDistance) {
            linkPairs.push([i, j]);
            links += 1;
          }
        }
      }
      const linkPositions = new Float32Array(linkPairs.length * 6);
      const linkColors = new Float32Array(linkPairs.length * 6);
      linkPairs.forEach(([a, b], k) => {
        linkPositions.set([points[a].x, points[a].y, points[a].z, points[b].x, points[b].y, points[b].z], k * 6);
        linkColors.set([nodeColors[a * 3], nodeColors[a * 3 + 1], nodeColors[a * 3 + 2], nodeColors[b * 3], nodeColors[b * 3 + 1], nodeColors[b * 3 + 2]], k * 6);
      });
      const linkGeometry = new THREE.BufferGeometry();
      linkGeometry.setAttribute("position", new THREE.BufferAttribute(linkPositions, 3));
      linkGeometry.setAttribute("color", new THREE.BufferAttribute(linkColors, 3));
      const linkMaterial = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
      globe.add(new THREE.LineSegments(linkGeometry, linkMaterial));

      // Signal pulses travelling along random links.
      const pulseCount = small ? 18 : 34;
      const pulsePositions = new Float32Array(pulseCount * 3);
      const pulseGeometry = new THREE.BufferGeometry();
      pulseGeometry.setAttribute("position", new THREE.BufferAttribute(pulsePositions, 3));
      const pulseMaterial = new THREE.PointsMaterial({ size: 0.2, map: dotTexture, color: lime, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      globe.add(new THREE.Points(pulseGeometry, pulseMaterial));
      const pulses = Array.from({ length: pulseCount }, () => ({
        link: linkPairs[Math.floor(Math.random() * linkPairs.length)] || [0, 0],
        t: Math.random(),
        speed: 0.004 + Math.random() * 0.01
      }));

      // Inner core and wireframe shell.
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.05, 2),
        new THREE.MeshBasicMaterial({ color: cyan, wireframe: true, transparent: true, opacity: 0.16 })
      );
      globe.add(core);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture, color: cyan, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.set(4.2, 4.2, 1);
      globe.add(glow);

      // Orbit rings.
      const rings = [
        { r: 3.05, tilt: [1.15, 0.2], color: lime, opacity: 0.35 },
        { r: 3.4, tilt: [1.4, -0.6], color: violet, opacity: 0.28 },
        { r: 3.75, tilt: [0.9, 0.9], color: cyan, opacity: 0.18 }
      ].map((ring) => {
        const mesh = new THREE.Mesh(
          new THREE.TorusGeometry(ring.r, 0.006, 8, 220),
          new THREE.MeshBasicMaterial({ color: ring.color, transparent: true, opacity: ring.opacity, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        mesh.rotation.set(ring.tilt[0], ring.tilt[1], 0);
        scene.add(mesh);
        return mesh;
      });
      // A satellite on the first ring.
      const satellite = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 16), new THREE.MeshBasicMaterial({ color: lime }));
      rings[0].add(satellite);

      // Pointer parallax.
      const target = { x: 0, y: 0 };
      const onPointer = (event: PointerEvent) => {
        const rect = node.getBoundingClientRect();
        target.x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
        target.y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      };
      window.addEventListener("pointermove", onPointer, { passive: true });

      const onResize = () => {
        camera.aspect = width() / height();
        camera.updateProjectionMatrix();
        renderer.setSize(width(), height());
        if (reduce) renderer.render(scene, camera);
      };
      const resizer = new ResizeObserver(onResize);
      resizer.observe(node);

      let visible = true;
      const watcher = new IntersectionObserver(([entry]) => {
        visible = Boolean(entry?.isIntersecting);
      });
      watcher.observe(node);

      const clock = new THREE.Clock();
      let frame = 0;
      const tick = () => {
        frame = requestAnimationFrame(tick);
        if (!visible || document.hidden) return;
        const time = clock.getElapsedTime();
        globe.rotation.y = time * 0.12 + target.x * 0.35;
        globe.rotation.x = Math.sin(time * 0.2) * 0.12 + target.y * 0.25;
        core.rotation.y = -time * 0.3;
        core.rotation.z = time * 0.15;
        rings.forEach((ring, index) => (ring.rotation.z = time * (0.1 + index * 0.05) * (index % 2 ? -1 : 1)));
        satellite.position.set(Math.cos(time * 0.8) * 3.05, Math.sin(time * 0.8) * 3.05, 0);
        glow.material.opacity = 0.28 + Math.sin(time * 1.6) * 0.08;
        pulses.forEach((pulse, index) => {
          pulse.t += pulse.speed;
          if (pulse.t >= 1) {
            pulse.t = 0;
            pulse.link = linkPairs[Math.floor(Math.random() * linkPairs.length)] || pulse.link;
          }
          const a = points[pulse.link[0]];
          const b = points[pulse.link[1]];
          pulsePositions.set([a.x + (b.x - a.x) * pulse.t, a.y + (b.y - a.y) * pulse.t, a.z + (b.z - a.z) * pulse.t], index * 3);
        });
        pulseGeometry.attributes.position.needsUpdate = true;
        camera.position.x += (target.x * 0.4 - camera.position.x) * 0.03;
        camera.position.y += (-target.y * 0.3 - camera.position.y) * 0.03;
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      };

      if (reduce) {
        globe.rotation.set(0.15, 0.6, 0);
        renderer.render(scene, camera);
      } else {
        tick();
      }
      setReady(true);

      cleanup = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onPointer);
        resizer.disconnect();
        watcher.disconnect();
        scene.traverse((object) => {
          const mesh = object as unknown as { geometry?: { dispose: () => void }; material?: { dispose: () => void } };
          mesh.geometry?.dispose();
          mesh.material?.dispose();
        });
        dotTexture.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return (
    <div ref={host} className={`relative ${className}`}>
      {/* Static glow shown until (or instead of) the WebGL scene. */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 m-auto aspect-square w-3/4 rounded-full transition-opacity duration-1000 ${ready ? "opacity-0" : "opacity-100"}`}
        style={{ background: "radial-gradient(circle, rgba(56,226,214,0.35), rgba(150,124,255,0.15) 45%, transparent 70%)" }}
      />
    </div>
  );
}
