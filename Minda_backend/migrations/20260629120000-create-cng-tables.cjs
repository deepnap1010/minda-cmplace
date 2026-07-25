"use strict";

/**
 * Creates the CNG cylinder-tracking tables (all prefixed `cng_`).
 *
 * These tables are OWNED entirely by the CNG module (src/cng/). They are
 * standalone — no foreign-key constraints into the existing schema (the app
 * uses logical Sequelize associations with `constraints:false`, same as the
 * rest of the codebase). Nothing here touches any existing table.
 *
 * Indexes are created up front so the dashboard / live-processing / history /
 * machine queries are index-served from day one in production.
 *
 * Run with:  npm run migration   (npx sequelize-cli db:migrate)
 * Undo with: npx sequelize-cli db:migrate:undo
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const { UUID, BIGINT, INTEGER, STRING, DATE, BOOLEAN, TEXT } = Sequelize;
    // JSON-ish columns are TEXT (NVARCHAR(MAX)) + JSON in the model layer —
    // the codebase pattern for SQL Server (DataTypes.JSON breaks on tedious).
    const JSONType = TEXT;
    const uuidPk = {
      type: UUID,
      defaultValue: Sequelize.literal("NEWID()"),
      primaryKey: true,
      allowNull: false,
    };
    const stamps = {
      created_at: { type: DATE, allowNull: true },
      updated_at: { type: DATE, allowNull: true },
    };

    const createIfMissing = async (table, columns) => {
      const exists = await queryInterface
        .describeTable(table)
        .then(() => true)
        .catch(() => false);
      if (!exists) await queryInterface.createTable(table, columns);
    };

    const addIndexIfMissing = async (table, name, fields) => {
      const [rows] = await queryInterface.sequelize.query(
        `SELECT 1 FROM sys.indexes WHERE name = :name`,
        { replacements: { name } }
      );
      if (!rows || rows.length === 0) {
        await queryInterface.addIndex(table, { name, fields });
      }
    };

    // 1) cng_cylinder — one row per cylinder; Pipe ID is the business key.
    await createIfMissing("cng_cylinder", {
      _id: uuidPk,
      pipe_id: { type: STRING(255), allowNull: false },
      serial: { type: STRING(100), allowNull: true },
      model: { type: STRING(50), allowNull: true },
      heat_no: { type: STRING(100), allowNull: true },
      batch: { type: STRING(100), allowNull: true },
      line: { type: STRING(50), allowNull: true },
      shift: { type: STRING(20), allowNull: true },
      current_stage: { type: INTEGER, allowNull: true }, // 1-based stage no the cyl is at
      status: { type: STRING(20), allowNull: true }, // live | pass | fail
      fail_stage: { type: INTEGER, allowNull: true },
      started_at: { type: DATE, allowNull: true },
      completed_at: { type: DATE, allowNull: true },
      ...stamps,
    });
    await addIndexIfMissing("cng_cylinder", "UX_cng_cylinder_pipe_id", [
      { name: "pipe_id" },
    ]);
    await addIndexIfMissing("cng_cylinder", "IX_cng_cylinder_status_stage", [
      "status",
      "current_stage",
    ]);
    await addIndexIfMissing("cng_cylinder", "IX_cng_cylinder_created", [
      { name: "created_at", order: "DESC" },
    ]);
    await addIndexIfMissing("cng_cylinder", "IX_cng_cylinder_heat", ["heat_no"]);

    // 2) cng_stage_record — per-stage genealogy / sign-off for each cylinder.
    await createIfMissing("cng_stage_record", {
      _id: uuidPk,
      cylinder_id: { type: UUID, allowNull: true }, // logical FK -> cng_cylinder._id
      pipe_id: { type: STRING(255), allowNull: false }, // denormalised for fast lookup
      stage_no: { type: INTEGER, allowNull: false }, // 1..21
      stage_name: { type: STRING(100), allowNull: true },
      status: { type: STRING(20), allowNull: true }, // done | live | fail | pend
      is_gate: { type: BOOLEAN, allowNull: true, defaultValue: false },
      result: { type: STRING(20), allowNull: true }, // PASS | FAIL | null
      values: { type: JSONType, allowNull: true }, // captured values (flexible)
      operator_id: { type: STRING(50), allowNull: true },
      started_at: { type: DATE, allowNull: true },
      completed_at: { type: DATE, allowNull: true },
      ...stamps,
    });
    await addIndexIfMissing("cng_stage_record", "IX_cng_stage_pipe_stage", [
      "pipe_id",
      "stage_no",
    ]);
    await addIndexIfMissing("cng_stage_record", "IX_cng_stage_cylinder", [
      "cylinder_id",
    ]);
    await addIndexIfMissing("cng_stage_record", "IX_cng_stage_stage_status", [
      "stage_no",
      "status",
    ]);

    // 3) cng_machine — machine master for the CNG stations.
    await createIfMissing("cng_machine", {
      _id: uuidPk,
      machine_id: { type: STRING(100), allowNull: false }, // e.g. PC-2, IHF-2
      name: { type: STRING(255), allowNull: true },
      stage_name: { type: STRING(100), allowNull: true },
      stage_no: { type: INTEGER, allowNull: true },
      line: { type: STRING(50), allowNull: true },
      status: { type: STRING(20), allowNull: true }, // run | idle | err
      current_pipe_id: { type: STRING(255), allowNull: true },
      last_pipe_id: { type: STRING(255), allowNull: true },
      cleared_today: { type: INTEGER, allowNull: true },
      meta: { type: JSONType, allowNull: true }, // gauges config, primary metric, etc.
      last_seen_at: { type: DATE, allowNull: true },
      ...stamps,
    });
    await addIndexIfMissing("cng_machine", "UX_cng_machine_machine_id", [
      { name: "machine_id" },
    ]);
    await addIndexIfMissing("cng_machine", "IX_cng_machine_stage", ["stage_no"]);
    await addIndexIfMissing("cng_machine", "IX_cng_machine_status", ["status"]);

    // 4) cng_machine_reading — high-volume IoT telemetry (time-series).
    //    BIGINT identity PK (cheap inserts, no GUID fragmentation).
    await createIfMissing("cng_machine_reading", {
      id: { type: BIGINT, primaryKey: true, autoIncrement: true, allowNull: false },
      machine_id: { type: STRING(100), allowNull: false },
      pipe_id: { type: STRING(255), allowNull: true },
      stage_no: { type: INTEGER, allowNull: true },
      payload: { type: JSONType, allowNull: true }, // raw readings (any shape)
      recorded_at: { type: DATE, allowNull: true }, // device time / arrival time
      ...stamps,
    });
    await addIndexIfMissing("cng_machine_reading", "IX_cng_reading_machine_time", [
      "machine_id",
      { name: "recorded_at", order: "DESC" },
    ]);
    await addIndexIfMissing("cng_machine_reading", "IX_cng_reading_pipe_stage", [
      "pipe_id",
      "stage_no",
    ]);
    await addIndexIfMissing("cng_machine_reading", "IX_cng_reading_time", [
      { name: "recorded_at", order: "DESC" },
    ]);

    // 5) cng_ingest_key — API keys machines use to push telemetry (hashed).
    await createIfMissing("cng_ingest_key", {
      _id: uuidPk,
      key_hash: { type: STRING(255), allowNull: false }, // sha256 of the api key
      label: { type: STRING(255), allowNull: true }, // which device/line
      active: { type: BOOLEAN, allowNull: true, defaultValue: true },
      last_used_at: { type: DATE, allowNull: true },
      ...stamps,
    });
    await addIndexIfMissing("cng_ingest_key", "IX_cng_ingest_key_hash", ["key_hash"]);
    await addIndexIfMissing("cng_ingest_key", "IX_cng_ingest_key_active", ["active"]);

    // 6) cng_defect — rejections, with the machine + captured-vs-spec values.
    await createIfMissing("cng_defect", {
      _id: uuidPk,
      cylinder_id: { type: UUID, allowNull: true }, // logical FK -> cng_cylinder._id
      pipe_id: { type: STRING(255), allowNull: false },
      stage_no: { type: INTEGER, allowNull: true },
      stage_name: { type: STRING(100), allowNull: true },
      machine_id: { type: STRING(100), allowNull: true },
      captured: { type: STRING(255), allowNull: true },
      spec: { type: STRING(255), allowNull: true },
      batch: { type: STRING(100), allowNull: true },
      occurred_at: { type: DATE, allowNull: true },
      ...stamps,
    });
    await addIndexIfMissing("cng_defect", "IX_cng_defect_pipe", ["pipe_id"]);
    await addIndexIfMissing("cng_defect", "IX_cng_defect_stage", ["stage_no"]);
    await addIndexIfMissing("cng_defect", "IX_cng_defect_machine", ["machine_id"]);
    await addIndexIfMissing("cng_defect", "IX_cng_defect_time", [
      { name: "occurred_at", order: "DESC" },
    ]);
  },

  async down(queryInterface) {
    // Drop in reverse dependency order (no hard FKs, so order is cosmetic).
    for (const table of [
      "cng_defect",
      "cng_ingest_key",
      "cng_machine_reading",
      "cng_machine",
      "cng_stage_record",
      "cng_cylinder",
    ]) {
      await queryInterface.dropTable(table).catch(() => {});
    }
  },
};
