import { designPhotos } from "../modules/design/contracts";
import type { PanelElement } from "../modules/design/folded-card";

export function ElementArtwork({ type, weight = 2 }: { type: PanelElement["style"]; weight?: number }) {
  if (Object.hasOwn(designPhotos, type)) {
    const photo = designPhotos[type as keyof typeof designPhotos];
    return <img src={photo.url} alt="" draggable={false} loading="lazy" />;
  }
  const illustrations = {
    botanical: <><path d="M16 55q19-8 32-45M26 49q14-5 31-7" /><path fill="currentColor" fillOpacity=".32" d="M23 51Q6 45 9 25q17 1 18 21m4-5q-9-11-7-27 14 6 13 20m2-3q1-17 14-22 3 13-10 24m-3 13q8-13 22-8-4 11-22 8" /></>,
    balloons: <><path d="M21 36q-8 11 0 23m13-16q10 9 3 17m10-29q8 13 2 26" /><ellipse cx="20" cy="23" rx="13" ry="16" fill="currentColor" fillOpacity=".25" /><ellipse cx="36" cy="29" rx="12" ry="15" fill="currentColor" fillOpacity=".4" /><ellipse cx="48" cy="17" rx="10" ry="13" fill="currentColor" fillOpacity=".15" /></>,
    rings: <><circle cx="24" cy="38" r="16" /><circle cx="43" cy="35" r="16" /><path d="m35 17 4-7h8l4 7m0 0-8 6-8-6m4-7 4 13 4-13" /></>,
    stars: <><path fill="currentColor" fillOpacity=".3" d="M32 7q3 20 20 25-17 5-20 25-4-20-20-25Q28 27 32 7Z" /><path d="M13 12v10m-5-5h10m34 25v11m-6-5h12" /></>,
    graduation: <><path fill="currentColor" fillOpacity=".25" d="m5 23 27-13 27 13-27 13Z"/><path d="M16 30v13q15 13 32 0V30m10-7v20m-3 4h6l-3-6Z" /></>,
    candle: <><path d="M14 54h36m-25-5V24h14v25m-14-17 14 7m-14-1 14 7"/><path fill="currentColor" fillOpacity=".4" d="M32 22c-11-5-2-12 1-19 1 7 8 14-1 19Z" /></>,
    seal: <><path fill="currentColor" fillOpacity=".75" d="M32 4c6 1 8 5 14 5 7 0 5 7 11 11 6 5 2 10 2 14 1 7-6 11-8 16-2 6-8 6-13 8-5 3-11-1-16 0-7-1-7-7-12-10-5-4-5-10-4-14-4-6 2-11 3-17 3-5 9-5 13-11Z"/><circle cx="32" cy="32" r="20" stroke="#fff6dc" opacity=".55" /><path stroke="#fff6dc" opacity=".8" d="M21 32h22v12H21zm0 0 11 8 11-8m-14-5 3-5 3 5" /></>,
    ribbon: <><path fill="currentColor" fillOpacity=".27" d="M31 25Q8 2 8 20q-1 21 23 10m2-5Q56 2 56 20q1 21-23 10m-5 0L14 55l12-3 4 7 5-24m2-4 13 24-11-3-5 7-3-24" /><circle cx="32" cy="28" r="5" fill="currentColor" /></>,
    stamp: <><rect x="8" y="6" width="48" height="52" rx="4" strokeDasharray="2 3" fill="currentColor" fillOpacity=".14" /><path d="M18 48h28V25L32 14 18 25Zm6-16h16v10H24m0-10 8 6 8-6" /></>,
    confetti: <><path d="m12 14 6 8m12 19 6 8m10-34-5 9m-29 23 8-4m25 1 6-8m-23-8h5m-3-3v6" /><circle cx="52" cy="14" r="3" fill="currentColor"/><circle cx="19" cy="31" r="2" fill="currentColor"/><circle cx="43" cy="54" r="3" fill="currentColor" /></>,
  };
  if (!Object.hasOwn(illustrations, type)) return null;
  return <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth={Math.max(1, weight)} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {illustrations[type as keyof typeof illustrations]}
  </svg>;
}
