export const permissions = {
  confirmed: "I know these people and they're happy to hear from me this way.",
  terms: "I agree to the Terms and Privacy notice.",
  smsConsent:
    "Each person I'm texting has agreed to get this text. One message per person. Message and data rates may apply. They can reply STOP to opt out or HELP for help.",
};
export function consentRecord(sms: boolean) {
  return JSON.stringify({
    version: 1,
    confirmed: permissions.confirmed,
    terms: permissions.terms,
    ...(sms ? { smsConsent: permissions.smsConsent } : {}),
  });
}
