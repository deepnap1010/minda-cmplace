import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "../../sequelize.js";

// API keys that machines use to push telemetry. Only the SHA-256 hash is
// stored — never the plaintext key.
export const CngIngestKeyModel = sequelize.define(
  "CngIngestKey",
  {
    _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
    key_hash: { type: DataTypes.STRING(255), allowNull: false },
    label: { type: DataTypes.STRING(255), allowNull: true },
    active: { type: DataTypes.BOOLEAN, allowNull: true, defaultValue: true },
    last_used_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: "cng_ingest_key", timestamps: true, createdAt: "created_at", updatedAt: "updated_at" }
);
