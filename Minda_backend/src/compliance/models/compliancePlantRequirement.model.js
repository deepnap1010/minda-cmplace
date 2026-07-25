import { DataTypes, Sequelize } from "sequelize";
import { sequelize } from "../../sequelize.js";

// Which compliance sub-categories (and/or whole categories) a plant is REQUIRED
// to fulfil. Admin defines this per plant.
//   template_id set  -> a specific sub-category compliance is required
//   template_id null -> the WHOLE category is required (legacy / "select all")
// The unique(plant_id, category_id) constraint was dropped because a plant may
// now hold many sub-category rows under the same category.
export const CompliancePlantRequirementModel = sequelize.define(
    "CompliancePlantRequirement",
    {
        _id: { type: DataTypes.UUID, defaultValue: Sequelize.literal("NEWID()"), primaryKey: true },
        plant_id: { type: DataTypes.UUID, allowNull: false },
        category_id: { type: DataTypes.UUID, allowNull: false },
        template_id: { type: DataTypes.UUID, allowNull: true },
        is_required: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
        note: { type: DataTypes.STRING(500), allowNull: true },
    },
    {
        tableName: "compliance_plant_requirements",
        timestamps: true,
        indexes: [
            { fields: ["plant_id"] },
            { fields: ["category_id"] },
            { fields: ["template_id"] },
        ],
    }
);

CompliancePlantRequirementModel.prototype.toJSON = function () {
    return this.get({ plain: true });
};
