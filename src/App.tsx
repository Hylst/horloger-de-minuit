import { useEffect, useRef, useState } from "react";
import { GameEngine } from "./game/GameEngine.js";

function removeBoot() {
  const boot = document.getElementById("hm-boot");
  if (boot) boot.remove();
}

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const perfRef = useRef<HTMLDivElement>(null);
  const [debug, setDebug] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const isDebug = new URLSearchParams(window.location.search).has("debug");
    setDebug(isDebug);
    let cancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let engine: GameEngine | null = null;
    const build = () => {
      if (cancelled) return;
      engine = new GameEngine(host);
      if (isDebug) (window as unknown as { __hm?: unknown }).__hm = engine;
      removeBoot();
      setReady(true);
    };
    // Deux images laissees au navigateur pour peindre l'ecran de chargement
    // statique d'index.html avant la construction synchrone du diorama.
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(build);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      engine?.destroy();
      delete (window as unknown as { __hm?: unknown }).__hm;
    };
  }, []);

  useEffect(() => {
    if (!ready || !debug) return;
    const update = () => {
      const el = perfRef.current;
      const api = (window as unknown as { __hm?: Record<string, any> }).__hm;
      if (!el || !api || !api.perf) return;
      const p = api.perf;
      const q = api.quality;
      const mode = q ? `${q.label}${api.qualitySetting === "auto" ? " (auto)" : ""}` : "";
      el.textContent = `${Math.round(p.fps)} FPS · ${Number(p.frameMs).toFixed(1)} ms · ${p.drawCalls} appels · ${p.triangles} triangles · ${mode}`;
    };
    update();
    const id = window.setInterval(update, 400);
    return () => window.clearInterval(id);
  }, [ready, debug]);

  return (
    <>
      <main ref={hostRef} className="hm-host" aria-label="L'Horloger de Minuit" style={{ position: "fixed", inset: 0 }} />
      {ready && debug && <div id="hm-perf" className="hm-perf" ref={perfRef} aria-hidden="true" />}
    </>
  );
}
