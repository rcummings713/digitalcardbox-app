import { useState, type ReactNode } from "react";
import { useFittedBoard } from "./useFittedBoard";

/** Keep the current page mounted when switching to its regular responsive view. */
export function InfoLayout({ children }: { children: ReactNode }) {
  const [fullSize, setFullSize] = useState(false);
  const frame = useFittedBoard(!fullSize);
  return <div className={fullSize ? "info-native" : "info-frame"} ref={frame}>
    <div className="info-board">
      <button type="button" className="info-zoom secondary" aria-pressed={fullSize}
        onClick={() => {
          setFullSize(!fullSize);
          window.scrollTo({ top: 0, behavior: "instant" });
        }}>
        {fullSize ? "Fit to screen" : "Use full-size controls"}
      </button>
      {children}
    </div>
  </div>;
}
