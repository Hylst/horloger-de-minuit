import { useEffect, useRef } from "react";
import { GameEngine } from "./game/GameEngine.js";

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const engine = new GameEngine(host);
    if (new URLSearchParams(window.location.search).has("debug")) {
      (window as unknown as { __hm?: unknown }).__hm = engine;
    }
    return () => {
      engine.destroy();
      delete (window as unknown as { __hm?: unknown }).__hm;
    };
  }, []);

  return <main ref={hostRef} className="hm-host" aria-label="L'Horloger de Minuit" style={{ position: "fixed", inset: 0 }} />;
}
