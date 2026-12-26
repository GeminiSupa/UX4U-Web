"use client";

import { useEffect, useLayoutEffect, useRef, type ComponentProps } from "react";

/** A text box that is always as tall as its text. CSS field-sizing does this too, but not on every phone. */
export function AutoArea({ boxRef, className = "", ...props }: ComponentProps<"textarea"> & { boxRef?: React.RefObject<HTMLTextAreaElement | null> }) {
  const own = useRef<HTMLTextAreaElement>(null);
  const box = boxRef || own;
  const fit = () => {
    const area = box.current;
    if (!area?.offsetWidth) return;
    area.style.height = "auto";
    area.style.height = `${area.scrollHeight}px`;
  };
  useLayoutEffect(fit, [props.value]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let width = 0;
    // Also runs when the box comes back from a hidden tab or the phone is turned.
    const watch = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width === width) return;
      width = entry.contentRect.width;
      fit();
    });
    if (box.current) watch.observe(box.current);
    return () => watch.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <textarea ref={box} className={`block w-full resize-none overflow-hidden bg-transparent outline-none ${className}`} {...props} />;
}
