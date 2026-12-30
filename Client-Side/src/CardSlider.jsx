import { Children, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./CardSlider.css";

export default function CardSlider({ label, children, className = "" }) {
  const track = useRef(null),
    id = useId();
  const count = Children.count(children);
  const [{ index, last, visible }, update] = useState({
    index: 0,
    last: 0,
    visible: 1,
  });
  const contentKey = Children.toArray(children)
    .map((item) => item.key)
    .join("|");
  function stepSize(el) {
    return el.children.length > 1
      ? el.children[1].offsetLeft - el.children[0].offsetLeft
      : el.clientWidth;
  }
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    let frame;
    function measure() {
      const step = stepSize(el);
      if (!step) return;
      const max = Math.max(
        0,
        Math.round((el.scrollWidth - el.clientWidth) / step),
      );
      const pos = Math.max(0, Math.min(max, Math.round(el.scrollLeft / step)));
      update((prev) =>
        prev.index === pos && prev.last === max && prev.visible === count - max
          ? prev
          : { index: pos, last: max, visible: count - max },
      );
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    }
    el.scrollLeft = 0;
    measure();
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    el.addEventListener("scroll", schedule, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", schedule);
      cancelAnimationFrame(frame);
    };
  }, [contentKey, count]);
  function slide(to) {
    const el = track.current;
    const next = Math.min(last, Math.max(0, to));
    el.scrollTo({
      left: next * stepSize(el),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  if (!count) return null;
  const start = Math.max(0, Math.min(index - 3, last - 6));
  return (
    <section
      className="hc-slider"
      aria-roledescription="carousel"
      aria-label={label}
    >
      <div
        ref={track}
        id={id}
        tabIndex={last ? 0 : -1}
        className={"hc-track " + className}
        aria-label={label}
        role="group"
        onKeyDown={(e) => {
          if (e.metaKey || e.altKey || e.ctrlKey || !last) return;
          const focused = Array.from(track.current.children).indexOf(e.target);
          const cursor = focused < 0 ? index : focused;
          const to = {
            ArrowLeft: cursor - 1,
            ArrowRight: cursor + 1,
            Home: 0,
            End: count - 1,
          }[e.key];
          if (to === undefined) return;
          e.preventDefault();
          if (focused >= 0)
            track.current.children[Math.max(0, Math.min(count - 1, to))].focus({
              preventScroll: true,
            });
          slide(to);
        }}
      >
        {children}
      </div>
      {last > 0 && (
        <div className="hc-controls">
          <button
            type="button"
            aria-label={"Previous " + label}
            aria-controls={id}
            disabled={!index}
            onClick={() => slide(index - 1)}
          >
            <ChevronLeft size={20} />
          </button>
          <div className="hc-dots">
            {Array.from(
              { length: Math.min(last + 1, 7) },
              (_, i) => start + i,
            ).map((n) => (
              <button
                type="button"
                key={n}
                aria-current={n === index ? "true" : undefined}
                aria-label={label + " starting at " + (n + 1)}
                aria-controls={id}
                onClick={() => slide(n)}
              />
            ))}
          </div>
          <span aria-live="polite" aria-atomic="true">
            {index + 1}
            {visible > 1 ? "–" + Math.min(count, index + visible) : ""} /{" "}
            {count}
          </span>
          <button
            type="button"
            aria-label={"Next " + label}
            aria-controls={id}
            disabled={index === last}
            onClick={() => slide(index + 1)}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </section>
  );
}
