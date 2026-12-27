import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FocusEvent, PointerEvent, ReactNode } from "react";
import styles from "./Tooltip.module.css";

interface Tip {
  value: string;
  label: string;
  x: number;
  y: number;
}

interface TooltipApi {
  show: (tip: Tip) => void;
  hide: () => void;
}

const TooltipContext = createContext<TooltipApi | null>(null);

/** One floating tooltip for a page: value first, label second; same content on hover and keyboard focus. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const ref = useRef<HTMLDivElement>(null);
  const hide = useCallback(() => {
    setTip(null);
  }, []);
  const api = useMemo(() => ({ show: setTip, hide }), [hide]);

  // a tap (touch) leaves the tooltip open: the next tap elsewhere or a scroll closes it
  useEffect(() => {
    if (!tip) return undefined;
    const options = { capture: true, passive: true };
    window.addEventListener("pointerdown", hide, options);
    window.addEventListener("scroll", hide, options);
    return () => {
      window.removeEventListener("pointerdown", hide, options);
      window.removeEventListener("scroll", hide, options);
    };
  }, [tip, hide]);

  // keep the tooltip inside the window, once its size is known
  useLayoutEffect(() => {
    const el = ref.current;
    if (!tip || !el) return;
    setPosition({
      left: Math.min(tip.x + 12, window.innerWidth - el.offsetWidth - 8),
      top: Math.min(tip.y + 12, window.innerHeight - el.offsetHeight - 8),
    });
  }, [tip]);

  return (
    <TooltipContext value={api}>
      {children}
      {tip && (
        <div ref={ref} role="tooltip" className={styles.tip} style={position}>
          <b>{tip.value}</b>
          <br />
          {tip.label}
        </div>
      )}
    </TooltipContext>
  );
}

/** Props that show `value` / `label` in the page tooltip, for an SVG element made focusable: on hover, on keyboard
 * focus, and on a tap on touch screens. */
export function useTooltip(value: string, label: string) {
  const api = use(TooltipContext);
  if (!api) throw new Error("useTooltip() hors de <TooltipProvider>");
  const { show, hide } = api;
  return {
    tabIndex: 0,
    onPointerMove: (e: PointerEvent) => {
      show({ value, label, x: e.clientX, y: e.clientY });
    },
    onPointerDown: (e: PointerEvent) => {
      show({ value, label, x: e.clientX, y: e.clientY });
    },
    onFocus: (e: FocusEvent) => {
      const r = e.currentTarget.getBoundingClientRect();
      show({ value, label, x: r.left + r.width / 2, y: r.top });
    },
    onPointerLeave: (e: PointerEvent) => {
      // a finger leaves the element as soon as it lifts: the tooltip of a tap stays
      if (e.pointerType !== "touch") hide();
    },
    onBlur: hide,
  };
}
