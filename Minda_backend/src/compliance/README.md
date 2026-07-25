# Compliance module (backend)

Self-contained, NestJS-style feature module. Everything lives under
`src/compliance/`. The host app touches it in exactly **one place** —
mounting the router in `src/routes.js`:

```js
import ComplianceRoutes from './compliance/routes/compliance.routes.js'
routes.use('/compliance', Authorization, ComplianceRoutes)
```

Associations self-register on first import (`models/index.js`), so the host
`initModels.js` needs no changes — same pattern as `src/cng`.

## Structure
```
compliance/
  compliance.constants.js     field types, statuses, SYSTEM_FIELD_COLUMNS, DEFAULT_FIELDS
  models/    complianceCategory · complianceField · compliancePlantRequirement · compliance · index.js
  services/  one per model + the register/stats/form-config logic
  controllers/  thin HTTP handlers
  validation/   yup schemas
  routes/    compliance.routes.js  (aggregates every endpoint)
  setup.js   create tables + add custom_data column (idempotent)
  seed.js    seed 8 categories, ~85 items, 14 default form fields
  seed/      the generated seed data
```

## Endpoints (under `/api/v1/compliance`)
- `GET /list`, `POST /create`, `PUT /update/:id`, `DELETE /delete/:id`, `GET /stats`
- `GET /form-config?plant_id=` — dynamic field list + allowed categories
- `GET /fields`, `POST /field/create`, `PUT /field/update/:id`, `DELETE /field/delete/:id`
- `GET /categories`, `POST /category/create`, `PUT /category/update/:id`, `DELETE /category/delete/:id`
- `GET /plant/:plantId/requirements`, `PUT /plant/:plantId/requirements`

## Data model
- **compliance_fields** — the form-builder (label, type, options, required/important, order). System
  fields map to real columns; custom fields are stored on each record in `compliances.custom_data` (JSON).
- **compliance_plant_requirements** — which categories each plant must maintain (scopes the create form).
- **compliances / compliance_categories** — the register + groups. `status` is derived from `expiry_date`,
  never stored.

## Setup
```
npm run compliance:setup   # create tables + custom_data column (idempotent)
npm run compliance:seed    # categories + items + default form fields
```
