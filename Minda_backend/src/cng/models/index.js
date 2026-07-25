// Minda_backend/src/cng/models/index.js
import { CngCylinderModel } from "./cngCylinder.model.js";
import { CngStageRecordModel } from "./cngStageRecord.model.js";
import { CngMachineModel } from "./cngMachine.model.js";
import { CngMachineReadingModel } from "./cngMachineReading.model.js";
import { CngIngestKeyModel } from "./cngIngestKey.model.js";
import { CngDefectModel } from "./cngDefect.model.js";
import { CngChecklistModel } from "./cngChecklist.model.js";
import { CngSerialConfigModel } from "./cngSerialConfig.model.js";
import { CngLineModel } from "./cngLine.model.js";
import { CngMachineAssignmentModel } from "./cngMachineAssignment.model.js";
import { CngStageModel } from "./cngStage.model.js";
import { CngOperatorAssignmentModel } from "./cngOperatorAssignment.model.js";
import { CngBladeChangeModel } from "./cngBladeChange.model.js";
import { CngOperatorLineModel } from "./cngOperatorLine.model.js";
import { CngChecklistTemplateModel } from "./cngChecklistTemplate.model.js";
import { CngSettingModel } from "./cngSetting.model.js";
import { CngChecklistStageFormModel } from "./cngChecklistStageForm.model.js";
import { CngReasonModel } from "./cngReason.model.js";

// CNG-only associations. Logical only (constraints:false) — same convention as
// the existing initModels.js, so no DB-level FKs are added into the schema.
// Joined on the business key `pipe_id`. Registered once on first import of any
// CNG model/service, so we never touch the app's initModels.js.
let cngAssociationsInitialised = false;

export const initCngAssociations = () => {
  if (cngAssociationsInitialised) return;

  CngCylinderModel.hasMany(CngStageRecordModel, {
    foreignKey: "pipe_id",
    sourceKey: "pipe_id",
    as: "stages",
    constraints: false,
  });
  CngStageRecordModel.belongsTo(CngCylinderModel, {
    foreignKey: "pipe_id",
    targetKey: "pipe_id",
    as: "cylinder",
    constraints: false,
  });

  CngCylinderModel.hasMany(CngDefectModel, {
    foreignKey: "pipe_id",
    sourceKey: "pipe_id",
    as: "defects",
    constraints: false,
  });
  CngDefectModel.belongsTo(CngCylinderModel, {
    foreignKey: "pipe_id",
    targetKey: "pipe_id",
    as: "cylinder",
    constraints: false,
  });

  cngAssociationsInitialised = true;
};

// Register on import so any consumer (service/controller) gets the associations.
initCngAssociations();

export {
  CngCylinderModel,
  CngStageRecordModel,
  CngMachineModel,
  CngMachineReadingModel,
  CngIngestKeyModel,
  CngDefectModel,
  CngChecklistModel,
  CngSerialConfigModel,
  CngLineModel,
  CngMachineAssignmentModel,
  CngStageModel,
  CngOperatorAssignmentModel,
  CngBladeChangeModel,
  CngOperatorLineModel,
  CngChecklistTemplateModel,
  CngSettingModel,
  CngChecklistStageFormModel,
  CngReasonModel,
};