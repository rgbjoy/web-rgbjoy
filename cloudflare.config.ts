import { bindings, defineConfig } from "cf/config"

export default defineConfig({
  accountId: "a2d77f674b4760e7a097973d7be4c815",
  worker: {
    name: "web-rgbjoy",
    compatibilityDate: "2026-09-21",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "vinext/server/fetch-handler",
    assets: {
      notFoundHandling: "none",
    },
    workersDev: true,
    previewUrls: false,
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        name: "web-rgbjoy",
        id: "801b9b88-b567-498e-8d2e-dba4d872322e",
      }),
      MEDIA: bindings.r2({
        name: "web-rgbjoy-media",
      }),
      DASHBOARD_LOGIN_LIMIT: bindings.rateLimit({
        namespace: "1001",
        simple: {
          limit: 5,
          period: 60,
        },
      }),
      MEDIA_PUBLIC_URL: bindings.text("https://web-rgbjoy.tom-a2d.workers.dev"),
      S3_REGION: bindings.text("us-east-1"),
      CONTACT_FROM: bindings.text("rgbjoy.com contact form <tom@rgbjoy.com>"),
      DASHBOARD_PASSWORD_HASH: bindings.secret(),
      DASHBOARD_SESSION_SECRET: bindings.secret(),
      S3_ACCESS_KEY_ID: bindings.secret(),
      S3_SECRET_ACCESS_KEY: bindings.secret(),
    },
  },
})
