/** The name of this build, like age-of-tyrants@1.2.0+abc1234. vite.config.ts sets it. */
declare const __RELEASE__: string;

/** Settings of a build. Without them nothing is sent: see docs/telemetry.md. */
interface ImportMetaEnv {
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_POSTHOG_KEY?: string;
  readonly VITE_POSTHOG_HOST?: string;
  readonly VITE_ENVIRONMENT?: string;
}
