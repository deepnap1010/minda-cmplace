import { DataTypes, Sequelize } from "sequelize";
import { sequelize } from "../sequelize.js";

export const PlantModel = sequelize.define(
    "Plant",
    {
        _id: {
            type: DataTypes.UUID,
            defaultValue: Sequelize.literal("NEWID()"),
            primaryKey: true,
        },
        plant_name: { type: DataTypes.STRING(255), allowNull: false },
        plant_address: { type: DataTypes.STRING(500), allowNull: true },
        company_id: { type: DataTypes.UUID, allowNull: false },
        description: { type: DataTypes.TEXT, allowNull: true },
        plant_code: { type: DataTypes.STRING(100), allowNull: true },
        gst:{type:DataTypes.STRING(100),allowNull:true},
        // How many operating shifts this plant runs (0 = none). Kept in sync with
        // `shifts.length` so existing "shift_count > 0" checks still work.
        shift_count: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },
        // Custom shift definitions for this plant: [{ name, start, end }] with
        // start/end as "HH:MM" (24h). Overnight shifts (end <= start) are allowed.
        // Employees of this plant are assigned one shift by name (user.shift).
        shifts: {
            type: DataTypes.TEXT,
            allowNull: true,
            get() {
                const v = this.getDataValue("shifts");
                try { return v ? JSON.parse(v) : []; } catch { return []; }
            },
            set(value) {
                this.setDataValue("shifts", Array.isArray(value) ? JSON.stringify(value) : (value ? String(value) : null));
            },
        },
    },
    {
        tableName: "plants",
        timestamps: true,
        indexes: [{ fields: ["plant_name", "company_id"] }],
    }
);

PlantModel.prototype.toJSON = function () {
    return this.get({ plain: true });
};

