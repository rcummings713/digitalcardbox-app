import type { ButtonHTMLAttributes } from "react";
import "./provider-button.css";

export type SignInProvider = "google" | "apple" | "facebook" | "amazon";

const providers = {
  google: { label: "Google", icon: "/signin/google.png" },
  apple: { label: "Apple", icon: "/signin/apple.svg" },
  facebook: { label: "Facebook", icon: "/signin/facebook.svg" },
  amazon: { label: "Amazon", icon: "/signin/amazon.svg" },
} as const;

// Presentation only: each caller retains its provider-readiness and OAuth rules.
export function ProviderButton({
  provider,
  label: buttonLabel,
  className = "",
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  provider: SignInProvider;
  label?: string;
}) {
  const { label, icon } = providers[provider];
  return (
    <button
      type="button"
      className={`provider-button provider-${provider} ${className}`.trim()}
      {...props}
    >
      <img
        className="provider-icon"
        src={icon}
        width="20"
        height="20"
        alt=""
        aria-hidden="true"
        draggable="false"
      />
      <span className="provider-label">{buttonLabel ?? `Continue with ${label}`}</span>
    </button>
  );
}
