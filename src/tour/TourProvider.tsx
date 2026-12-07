import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Pause, Play, SkipForward, Square } from "lucide-react";
import { SAMPLE_NAME, sampleTable } from "../demo/sample";
import { useWorkspace } from "../state/workspace";
import { TOUR_STEPS, type TourApi, type TourStep } from "./steps";
import styles from "./TourPanel.module.css";

type Status = "idle" | "running" | "paused" | "done" | "error";

interface TourValue {
  start: () => void;
  stop: () => void;
  status: Status;
  /** True while the caption panel is on screen. */
  panelOn: boolean;
}

const Ctx = createContext<TourValue | null>(null);

class Stopped extends Error {}

const READ_MIN = 3500;
const READ_MAX = 9000;
const readTime = (text: string) => Math.min(READ_MAX, Math.max(READ_MIN, 1800 + text.split(/\s+/).length * 330));
const delay = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

let highlighted: Element | null = null;
function setHighlight(el: Element | null) {
  highlighted?.classList.remove("tour-highlight");
  highlighted = el;
  el?.classList.add("tour-highlight");
}

/** React ignores a plain `el.value = x`, so use the native setter and fire the event it listens to. */
function setNativeValue(el: HTMLInputElement | HTMLSelectElement, value: string) {
  const isSelect = el instanceof HTMLSelectElement;
  const proto = isSelect ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event(isSelect ? "change" : "input", { bubbles: true }));
}

type ReadyHook = (id: string, n: number) => Promise<void>;

export function TourProvider({ children }: { children: ReactNode }) {
  const { openDataset } = useWorkspace();
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("idle");
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  const session = useRef(0);
  const paused = useRef(false);
  const skip = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const clearMarks = useCallback(() => {
    setHighlight(null);
    delete document.body.dataset.tourStep;
    delete document.body.dataset.tourReady;
  }, []);

  const stop = useCallback(() => {
    session.current++;
    paused.current = false;
    clearMarks();
    setStatus("idle");
  }, [clearMarks]);

  const run = useCallback(async (id: number) => {
    const alive = () => session.current === id;
    // A page can register this hook to be told when a scene is ready, for example to take a screenshot.
    const hook = (window as unknown as { __tourReady?: ReadyHook }).__tourReady;
    const speed = hook ? 0 : 1;

    const gate = async () => {
      while (paused.current && alive()) await delay(100);
      if (!alive()) throw new Stopped();
    };
    const sleep = async (ms: number) => {
      let left = ms * speed;
      while (left > 0) {
        await gate();
        if (skip.current) return;
        await delay(50);
        if (!paused.current) left -= 50;
      }
    };
    const wait = async (selector: string, timeout = 120_000) => {
      const t0 = Date.now();
      for (;;) {
        await gate();
        const el = document.querySelector<HTMLElement>(selector);
        if (el) return el;
        if (Date.now() - t0 > timeout) throw new Error(`The screen did not show what the demo expected (${selector}).`);
        await delay(100);
      }
    };

    try {
      for (let i = 0; i < TOUR_STEPS.length; i++) {
        await gate();
        const step: TourStep = TOUR_STEPS[i];
        skip.current = false;
        setIndex(i);
        document.body.dataset.tourStep = step.id;
        document.body.dataset.tourReady = "0";
        setHighlight(null);
        navigate(step.route);
        for (const sel of step.wait ?? []) await wait(sel);

        let shown = 0;
        const stepHighlight = () => setHighlight(step.highlight ? document.querySelector(step.highlight) : null);
        const api: TourApi = {
          wait,
          sleep,
          highlight: (sel) => setHighlight(sel ? document.querySelector(sel) : null),
          async click(selector) {
            const el = await wait(selector);
            el.scrollIntoView({ block: "nearest" });
            setHighlight(el);
            await sleep(700);
            await gate();
            el.click();
            await delay(150);
            await sleep(300);
            stepHighlight();
          },
          async setValue(selector, value) {
            const el = (await wait(selector)) as HTMLInputElement | HTMLSelectElement;
            setHighlight(el);
            await sleep(500);
            await gate();
            setNativeValue(el, value);
            await delay(150);
            await sleep(300);
            stepHighlight();
          },
          async show(ms) {
            stepHighlight();
            document.body.dataset.tourReady = "1";
            shown++;
            await hook?.(step.id, shown);
            await sleep(ms ?? readTime(step.text));
          },
          version: () => Number(document.querySelector('[data-tour="issues"]')?.getAttribute("data-tour-version") ?? 0),
          async settled(previous) {
            const t0 = Date.now();
            await delay(200);
            for (;;) {
              await gate();
              const el = document.querySelector('[data-tour="issues"]');
              const v = Number(el?.getAttribute("data-tour-version") ?? 0);
              if (el && v > previous && el.getAttribute("data-tour-state") === "ready" && !el.hasAttribute("data-tour-busy")) return;
              if (Date.now() - t0 > 300_000) throw new Error("The change took too long to finish.");
              await delay(100);
            }
          },
        };

        stepHighlight();
        await step.act?.(api);
        if (shown === 0) await api.show();
      }
      clearMarks();
      if (alive()) setStatus("done");
    } catch (err) {
      if (err instanceof Stopped || !alive()) return;
      clearMarks();
      setError(err instanceof Error ? err.message : "The demo could not continue.");
      setStatus("error");
    }
  }, [navigate, clearMarks]);

  const start = useCallback(() => {
    session.current++;
    const id = session.current;
    paused.current = false;
    clearMarks();
    openDataset(SAMPLE_NAME, sampleTable(), true, { encoding: "utf-8", delimiter: ",", hasHeader: true });
    setIndex(0);
    setError("");
    setStatus("running");
    navigate("/");
    void run(id);
  }, [openDataset, navigate, run, clearMarks]);

  useEffect(() => () => { session.current++; }, []);

  // While the demo runs, ignore real clicks and keys so a stray touch cannot knock it off course.
  const active = status === "running" || status === "paused";
  useEffect(() => {
    if (!active) return;
    const inPanel = (t: EventTarget | null) => !!(t instanceof Node && panelRef.current?.contains(t));
    const block = (e: Event) => {
      if (!e.isTrusted || inPanel(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const keys = (e: KeyboardEvent) => {
      if (!e.isTrusted || inPanel(e.target)) return;
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey || e.altKey) {
        if (k === "z" || k === "y") {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (k === "tab" || /^f\d+$/.test(k)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const types = ["click", "mousedown", "mouseup", "pointerdown", "pointerup", "dblclick", "contextmenu", "auxclick"];
    types.forEach((t) => document.addEventListener(t, block, true));
    document.addEventListener("keydown", keys, true);
    return () => {
      types.forEach((t) => document.removeEventListener(t, block, true));
      document.removeEventListener("keydown", keys, true);
    };
  }, [active]);

  const togglePause = () => {
    paused.current = !paused.current;
    setStatus(paused.current ? "paused" : "running");
  };
  const next = () => {
    skip.current = true;
  };

  const value = useMemo<TourValue>(() => ({ start, stop, status, panelOn: status !== "idle" }), [start, stop, status]);
  const step = TOUR_STEPS[Math.min(index, TOUR_STEPS.length - 1)];

  return (
    <Ctx.Provider value={value}>
      {children}
      {status !== "idle" && (
        <div ref={panelRef} className={styles.panel} data-tour-panel role="region" aria-label="Guided demo">
          {status === "done" ? (
            <>
              <h2>That is the whole flow</h2>
              <p>
                Everything you just saw ran on the real app: import, profile, preview, apply, undo, validate and export.
                Keep exploring the cleaned data, replay the demo, or reset it to the original.
              </p>
              <div className={styles.actions}>
                <button type="button" className="btn primary" onClick={stop}>Keep exploring</button>
                <button type="button" className="btn" onClick={start}>Replay the demo</button>
              </div>
            </>
          ) : status === "error" ? (
            <>
              <h2>The demo stopped</h2>
              <p role="alert">{error}</p>
              <div className={styles.actions}>
                <button type="button" className="btn primary" onClick={start}>Try again</button>
                <button type="button" className="btn" onClick={stop}>Close</button>
              </div>
            </>
          ) : (
            <>
              <div className={styles.head}>
                <span className={styles.count}>Guided demo, step {index + 1} of {TOUR_STEPS.length}</span>
                <div className={styles.actions}>
                  <button type="button" className="btn" onClick={togglePause}>
                    {status === "paused" ? <><Play size={14} strokeWidth={1.5} aria-hidden="true" /> Resume</> : <><Pause size={14} strokeWidth={1.5} aria-hidden="true" /> Pause</>}
                  </button>
                  <button type="button" className="btn" onClick={next}>
                    <SkipForward size={14} strokeWidth={1.5} aria-hidden="true" /> Next
                  </button>
                  <button type="button" className="btn" onClick={stop}>
                    <Square size={14} strokeWidth={1.5} aria-hidden="true" /> Stop
                  </button>
                </div>
              </div>
              <h2>{step.title}</h2>
              <p aria-live="polite">{step.text}</p>
              <progress value={index} max={TOUR_STEPS.length} aria-label="Demo progress" />
            </>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useTour(): TourValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTour must be used inside TourProvider");
  return v;
}
