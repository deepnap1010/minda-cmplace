import { syncFeedLogger } from "../utils/syncFeedLogger.js";

/**
 * Access log for the outbound template->SAP sync feed.
 *
 * Mounted BEFORE sapSyncApiKey so it records EVERY request that reaches the
 * app — including ones rejected for a bad/missing key. It never blocks or
 * alters the response; it only observes and writes one line per hit to the
 * dedicated sync-feed log file.
 *
 * NOTE: this can only see requests that actually reach Node. A connection
 * refused at the TCP layer (e.g. SAP's NIECONN_REFUSED) never gets here — for
 * that, check the reverse-proxy / firewall logs on the server.
 */
export const syncFeedAccessLog = (req, res, next) => {
  const startedAt = process.hrtime();

  const keyProvided = Boolean(
    req.headers["x-api-key"] ||
      req.headers.authorization?.startsWith("ApiKey ")
  );

  // Capture the response's `count` field without altering behaviour.
  let count;
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (body && typeof body === "object" && "count" in body) {
      count = body.count;
    }
    return sendJson(body);
  };

  res.on("finish", () => {
    const [s, ns] = process.hrtime(startedAt);
    const durationMs = (s * 1e3 + ns / 1e6).toFixed(1);

    let auth;
    if (res.statusCode === 401) auth = "REJECTED";
    else if (res.statusCode < 400) auth = "OK";
    else auth = "ERR";

    const line = [
      `ip=${req.ip}`,
      `method=${req.method}`,
      `path=${req.originalUrl}`,
      `key=${keyProvided ? "provided" : "missing"}`,
      `auth=${auth}`,
      `status=${res.statusCode}`,
      count !== undefined ? `count=${count}` : null,
      `dur=${durationMs}ms`,
      `ua=${JSON.stringify(req.headers["user-agent"] || "")}`,
    ]
      .filter(Boolean)
      .join(" ");

    syncFeedLogger.info(line);
  });

  next();
};
