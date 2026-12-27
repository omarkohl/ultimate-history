import { useRef } from "react";
import { PANELS, type Panel } from "./lib/panels";
import { panelStore } from "./panel-store";
import { useStore } from "zustand";
import { messages } from "./lib/messages";

const STEP = 24;

interface Props {
  panel: Panel;
  label: string;
  /** The side of the splitter that its panel is on. */
  side: "left" | "right";
}

export function Splitter({ panel, label, side }: Props) {
  const width = useStore(panelStore, (s) => s[panel]);
  const { resize, reset } = panelStore.getState();
  const drag = useRef<{ x: number; width: number } | null>(null);
  const sign = side === "left" ? 1 : -1;

  const rendered = (el: HTMLElement) => {
    const next =
      side === "left" ? el.previousElementSibling : el.nextElementSibling;
    return next?.getBoundingClientRect().width ?? width;
  };

  return (
    <div
      className="splitter"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={PANELS[panel].min}
      aria-valuemax={PANELS[panel].max}
      tabIndex={0}
      title={messages().app.resizeHint}
      onPointerDown={(e) => {
        if (e.button === 0) {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, width: rendered(e.currentTarget) };
        }
      }}
      onPointerMove={(e) => {
        if (drag.current) {
          resize(
            panel,
            drag.current.width + sign * (e.clientX - drag.current.x),
          );
        }
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onDoubleClick={() => {
        reset(panel);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          const towards = e.key === "ArrowRight" ? 1 : -1;
          resize(panel, rendered(e.currentTarget) + sign * towards * STEP);
        } else if (e.key === "Home") {
          resize(panel, PANELS[panel].min);
        } else if (e.key === "End") {
          resize(panel, PANELS[panel].max);
        } else if (e.key === "Enter") {
          reset(panel);
        } else {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      }}
    />
  );
}
