/** The name of this build, like age-of-tyrants@1.2.0+abc1234. vite.config.ts sets it. */
declare const __RELEASE__: string;

/** Settings of a build. */
interface ImportMetaEnv {
  /** `off` leaves the model viewer out, for a public website: see docs/hosting.md. */
  readonly VITE_MODEL_VIEWER?: string;
  // Without these nothing is sent: see docs/telemetry.md.
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_POSTHOG_KEY?: string;
  readonly VITE_POSTHOG_HOST?: string;
  readonly VITE_ENVIRONMENT?: string;
}
