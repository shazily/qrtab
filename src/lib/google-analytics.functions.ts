import { createServerFn } from "@tanstack/react-start";
import { validMeasurementId } from "./google-analytics";

// Only the public Measurement ID is returned, never connector credentials.
export const getAnalyticsConfig = createServerFn({ method: "GET" }).handler(() => ({
  measurementId: validMeasurementId(process.env["GOOGLE_ANALYTICS_MEASUREMENT_ID"]),
  enabled: process.env["GOOGLE_ANALYTICS_SAFE_TRACKING_ENABLED"] === "true",
}));