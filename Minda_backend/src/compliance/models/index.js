import { ComplianceCategoryModel } from "./complianceCategory.model.js";
import { ComplianceFieldModel } from "./complianceField.model.js";
import { CompliancePlantRequirementModel } from "./compliancePlantRequirement.model.js";
import { ComplianceModel } from "./compliance.model.js";

// Host models this module links to. These are the ONLY outside imports; swapping
// them (or removing the associations) is all it takes to reuse the module
// elsewhere.
import { CompanyModel } from "../../models/company.modal.js";
import { PlantModel } from "../../models/plant.modal.js";

// Logical associations only (constraints:false) — same convention as the app's
// initModels.js, so no DB-level FKs are added. Registered once on first import of
// any compliance model/service, so the host initModels.js never has to change.
let complianceAssociationsInitialised = false;

export const initComplianceAssociations = () => {
    if (complianceAssociationsInitialised) return;

    ComplianceCategoryModel.hasMany(ComplianceModel, { foreignKey: "category_id", as: "compliances", constraints: false });
    ComplianceModel.belongsTo(ComplianceCategoryModel, { foreignKey: "category_id", as: "category", constraints: false });

    ComplianceCategoryModel.hasMany(ComplianceFieldModel, { foreignKey: "category_id", as: "fields", constraints: false });
    ComplianceFieldModel.belongsTo(ComplianceCategoryModel, { foreignKey: "category_id", as: "category", constraints: false });

    CompanyModel.hasMany(ComplianceModel, { foreignKey: "company_id", as: "compliances", constraints: false });
    ComplianceModel.belongsTo(CompanyModel, { foreignKey: "company_id", as: "company", constraints: false });

    PlantModel.hasMany(ComplianceModel, { foreignKey: "plant_id", as: "compliances", constraints: false });
    ComplianceModel.belongsTo(PlantModel, { foreignKey: "plant_id", as: "plant", constraints: false });

    PlantModel.hasMany(CompliancePlantRequirementModel, { foreignKey: "plant_id", as: "complianceRequirements", constraints: false });
    CompliancePlantRequirementModel.belongsTo(PlantModel, { foreignKey: "plant_id", as: "plant", constraints: false });

    ComplianceCategoryModel.hasMany(CompliancePlantRequirementModel, { foreignKey: "category_id", as: "plantRequirements", constraints: false });
    CompliancePlantRequirementModel.belongsTo(ComplianceCategoryModel, { foreignKey: "category_id", as: "category", constraints: false });

    complianceAssociationsInitialised = true;
};

// Register on import so any consumer (service/controller) gets the associations.
initComplianceAssociations();

export {
    ComplianceCategoryModel,
    ComplianceFieldModel,
    CompliancePlantRequirementModel,
    ComplianceModel,
};
