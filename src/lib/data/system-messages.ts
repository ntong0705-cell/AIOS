/**
 * System monitor UI text content
 * Following Intent-Content Separation (KQV) principle
 */

export const SYSTEM_MONITOR_DATA = {
  title: "System Monitor",
  labels: {
    status: "Status:",
    latency: "Latency:",
    memory: "Memory:",
    cursor: "Cursor:",
    build: "Build:",
  },
  values: {
    status: "ONLINE",
    statusClassName: "text-green-600 font-bold",
    latency: "12ms",
    memory: "1024MB",
    cursorReady: "Ready",
    build: "v0.1.0-alpha",
  },
};
