import { DataTypes, Sequelize } from "sequelize";
import { sequelize } from "../../sequelize.js";

// The compliance groups (A–H by default). A table, not an enum, so the client
// can add/rename groups without a code change.
export const ComplianceCategoryModel = sequelize.define(
    "ComplianceCategory",
    {
        _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
        code: { type: DataTypes.STRING(10), allowNull: true },
        name: { type: DataTypes.STRING(255), allowNull: false, unique: true },
        description: { type: DataTypes.TEXT, allowNull: true },
        sort_order: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },
    },
    {
        tableName: "compliance_categories",
        timestamps: true,
        indexes: [{ fields: ["name"] }],
    }
);

ComplianceCategoryModel.prototype.toJSON = function () {
    return this.get({ plain: true });
};
