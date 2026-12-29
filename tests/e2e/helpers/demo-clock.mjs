import { mock } from "node:test";

// Keep the standalone demo server on the same date as the Playwright browser.
mock.timers.enable({ apis: ["Date"], now: new Date("2026-07-16T12:00:00Z") });
