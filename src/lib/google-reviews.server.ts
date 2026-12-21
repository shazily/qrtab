export async function googleRequest(path: string, fields: string, body?: Record<string, unknown>, request: typeof fetch = fetch) {
  const key = process.env["LOVABLE_API_KEY"];
  const connection = process.env["GOOGLE_MAPS_API_KEY"];
  if (!key || !connection) throw new Error("Connect Google Maps before loading public reviews");
  const response = await request(`https://connector-gateway.lovable.dev/google_maps${path}`, { method: body ? "POST" : "GET", signal: AbortSignal.timeout(10000), headers: { Authorization: `Bearer ${key}`, "X-Connection-Api-Key": connection, "Content-Type": "application/json", "X-Goog-FieldMask": fields }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!response.ok) {
    const text = await response.text();
    console.error(`Google reviews failed [${response.status}]: ${text}`);
    let message = text;
    try {
      const error = JSON.parse(text).error;
      message = error?.message ?? text;
      const reason = error?.details?.find((d: { reason?: string }) => d.reason)?.reason;
      if (reason === "API_KEY_HTTP_REFERRER_BLOCKED") message = "The Google Maps server key has website restrictions. The account owner needs to remove those restrictions from the server key only.";
      if (reason === "API_KEY_SERVICE_BLOCKED") message = "The Google Maps server key needs access to Places API (New).";
    } catch { /* Keep the provider message */ }
    throw new Error(`Google reviews [${response.status}]: ${message}`);
  }
  return response.json();
}