import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import winston from "winston";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Dedicated log location for the outbound SAP sync feed (Minda-Backend/logs).
export const SYNC_FEED_LOG_DIR = path.join(__dirname, "..", "..", "logs");
export const SYNC_FEED_LOG_FILE = path.join(SYNC_FEED_LOG_DIR, "sync-feed.log");

// Build the transport defensively: logging must never take the API down.
// If the file transport can't be created (e.g. permissions on the VM), fall
// back to console so hits are still recorded somewhere.
const transports = [];
try {
  fs.mkdirSync(SYNC_FEED_LOG_DIR, { recursive: true });
  transports.push(
    new winston.transports.File({
      filename: SYNC_FEED_LOG_FILE,
      maxsize: 5 * 1024 * 1024, // rotate every 5 MB
      maxFiles: 10, // keep 10 rotated files (~50 MB of history)
      tailable: true, // newest entries always live in sync-feed.log
    })
  );
} catch (err) {
  // eslint-disable-next-line no-console
  console.error(
    `sync-feed logger: file transport unavailable, using console. ${err?.message || err}`
  );
  transports.push(new winston.transports.Console());
}

// One flat, greppable line per request:  findstr 203.0.113.45 sync-feed.log
export const syncFeedLogger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ timestamp, message }) => `${timestamp} ${message}`)
  ),
  transports,
});

// A transport write error must not bubble up and crash the process.
syncFeedLogger.on("error", (err) => {
  // eslint-disable-next-line no-console
  console.error(`sync-feed logger error: ${err?.message || err}`);
});
