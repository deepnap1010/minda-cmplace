import crypto from "crypto";
import { CngIngestKeyModel } from "../models/index.js";
import { logger } from "../../utils/logger.js";

const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

// A missing/invalid key is a normal operational event for a public push
// endpoint (a probe, a misconfigured caller, a forgotten header). We answer
// 401 directly — with the same JSON body the rest of the API uses — and log a
// single concise line. We deliberately do NOT throw here: throwing routes into
// the global error handler, which re-emits every error as a full stack trace
// (server.js calls next(err) after responding). A 401's stack tells you
// nothing, so that would just be noise in the console.
const reject = (req, res, reason) => {
  logger.warn(
    `CNG auth rejected (${reason}) on ${req.method} ${req.originalUrl} from ${req.ip}`
  );
  return res.status(401).json({
    message: reason,
    statusCode: 401,
    status: "error",
    comingfrom: "requireCngApiKey()",
  });
};

// Machine-to-machine auth for the SAP / PLC push endpoints. Validates the
// `x-api-key` header against CNG_INGEST_API_KEY (env) OR an active hashed key
// in cng_ingest_key. No user session required.
export const requireCngApiKey = async (req, res, next) => {
  try {
    const key = req.headers["x-api-key"] || req.body?.apiKey || req.body?.api_key;
    if (!key) return reject(req, res, "Missing x-api-key header");

    const envKey = process.env.CNG_INGEST_API_KEY;
    if (envKey && key === envKey) return next();

    const row = await CngIngestKeyModel.findOne({
      where: { key_hash: sha256(key), active: true },
    });
    if (!row) return reject(req, res, "Invalid x-api-key");

    row.last_used_at = new Date();
    await row.save().catch(() => {});
    next();
  } catch (err) {
    // A genuine unexpected failure (e.g. DB unreachable during key lookup) —
    // let the global handler deal with it.
    next(err);
  }
};
