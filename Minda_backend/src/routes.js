import { Router } from 'express'

// ------------------  local imports -------------------
import { Authorization } from './middleware/Authorization.js'
import companyRoutes from './routes/company.routes.js'
import plantRoutes from './routes/plant.routes.js'
import roleRoutes from './routes/role.routes.js'
import usersRoutes from './routes/users.routes.js'
import processRoutes from './routes/process.routes.js'
import AssemblyRoutes from './routes/assembly.routes.js'
import PartRoutes from './routes/parts.routes.js'
import CheckItemRoutes from './routes/checklist.routes.js'
import CheckListHistoryRoutes from './routes/checkListHostory.routes.js'
import DashboardRoutes from './routes/dashboards.routes.js'
import TypesRoutes from './routes/types.routes.js'
import NotificationRoutes from './routes/notification.routes.js'
import departmentRoutes from './routes/department.routes.js'
import ReleaseGroupRoutes from './routes/releasingGroup.route.js'
import documentsRoutes from './routes/documents.routes.js'
import TemplateMasterRoutes from './routes/templateMaster.routes.js'
import WorkflowRoutes from './routes/workflow.routes.js'
import TemplateSubmissionRoutes from './routes/templateSubmission.routes.js'
import PlcDataRoutes from './routes/plcData.routes.js'
import { createPlcData } from './controller/plcData.controller.js'
import PlcProductRoutes from './routes/plcProduct.routes.js'
import QualityCheckRoutes from './routes/qualityCheck.routes.js'
import PlcDashboardRoutes from './routes/plcDashboard.routes.js'
import MachineHistoryRoutes from './routes/machineHistory.routes.js'
import StatusHistourRoutes from './routes/statusHistory.routes.js'
import EmailRoutes from './routes/email.routes.js'
import ProductionLogsRoutes from './routes/productionLogs.routes.js'
import ComplianceRoutes from './compliance/routes/compliance.routes.js'

// Outbound template->SAP sync feed (API-key auth, pull-based).
import TemplateSyncRoutes from './routes/templateSync.routes.js'
import { sapSyncApiKey } from './middleware/sapSyncApiKey.js'
import { syncFeedAccessLog } from './middleware/syncFeedAccessLog.js'

// SAP master-data cache (employees / materials / plants)
import SapMasterRoutes from './routes/sapMasterData.routes.js'
import { ingestSapPush } from './controller/sapMasterData.controller.js'

// CNG cylinder tracking module (self-contained in src/cng/)
import cngRoutes from './cng/routes/cng.routes.js'
import { ingest as cngIngest } from './cng/controllers/ingest.controller.js'
import { registerMachines as cngRegisterMachines } from './cng/controllers/cng.controller.js'
import { requireCngApiKey } from './cng/middleware/apiKey.js'

const routes = Router()

routes.use('/users', usersRoutes)
routes.use('/company', Authorization, companyRoutes)
routes.use('/plant', Authorization, plantRoutes)
routes.use('/roles', Authorization, roleRoutes)
routes.use('/process', Authorization, processRoutes)
routes.use('/assembly', Authorization, AssemblyRoutes)
routes.use('/parts', Authorization, PartRoutes)
routes.use('/checkitem', Authorization, CheckItemRoutes)
routes.use('/checkitem-history', Authorization, CheckListHistoryRoutes)
routes.use('/dashboard', Authorization, DashboardRoutes)
routes.use('/types', Authorization, TypesRoutes)
routes.use('/notification', Authorization, NotificationRoutes)
routes.use('/department', Authorization, departmentRoutes)
routes.use('/document', Authorization, documentsRoutes)
routes.use('/release-group', Authorization, ReleaseGroupRoutes)
routes.use('/template-master', Authorization, TemplateMasterRoutes)
routes.use('/workflow', Authorization, WorkflowRoutes)
routes.use('/template-submission', Authorization, TemplateSubmissionRoutes)

routes.get('/plc-data/ping', (_req, res) =>
  res.status(200).json({ message: 'plc-data route reachable' }),
)

routes.post('/plc-data', createPlcData) // PLC machines push data - no auth required

routes.use('/plc-data', PlcDataRoutes)
routes.use('/plc-dashboard', Authorization, PlcDashboardRoutes)
routes.use('/machine-history', Authorization, MachineHistoryRoutes)
routes.use('/plc-products', Authorization, PlcProductRoutes)

// Machine display names (device_id -> readable name) used by the reports.
routes.use('/plc-machines', Authorization, PlcMachineRoutes)

routes.use('/quality-check', Authorization, QualityCheckRoutes)
routes.use('/status-history', Authorization, StatusHistourRoutes)
routes.use('/email', Authorization, EmailRoutes)
routes.use('/production-logs', Authorization, ProductionLogsRoutes)
routes.use('/compliance', Authorization, ComplianceRoutes)

// Outbound template->SAP feed for Minda's engineers (API-key auth, NOT user login).
// syncFeedAccessLog runs first so every hit is recorded — including rejected keys.
routes.use('/sync', syncFeedAccessLog, sapSyncApiKey, TemplateSyncRoutes)

//
// SAP master data
//

// SAP pushes employees/materials/plants to this endpoint.
routes.post('/sap-master/ingest', sapSyncApiKey, ingestSapPush)

// UI reads cached SAP master data.
routes.use('/sap-master', Authorization, SapMasterRoutes)

//
// CNG — machine-to-machine push (SAP / PLC), NO user session.
//

// /ingest is OPEN (no key) so PLC/SAP devices can post live readings freely.
routes.post('/cng/ingest', cngIngest)

// Machine registration requires API key.
routes.post('/cng/machines', requireCngApiKey, cngRegisterMachines)

// CNG read routes (UI dashboards)
routes.use('/cng', Authorization, cngRoutes)

export default routes
