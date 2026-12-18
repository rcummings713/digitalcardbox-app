export const textLimits = {
  eventTitle: 60,
  hostNames: 60,
  eventLocation: 120,
  welcomeNote: 500,
  recipient: 32,
  sender: 40,
  headline: 60,
  detail: 90,
  punchline: 160,
  message: 600,
  signature: 40,
  designName: 40,
  accountName: 60,
  feedback: 2000,
} as const;

export function cardBlockLimit(id: string, front: boolean) {
  switch (id) {
    case "heading":
    case "cover-greeting":
    case "lettering-hook": return textLimits.headline;
    case "punchline": return textLimits.punchline;
    case "message": return textLimits.message;
    case "signature": return textLimits.signature;
    default: return front ? textLimits.detail : 200;
  }
}
