# Compliance module (frontend)

Self-contained, plug-and-play compliance UI. Everything lives under
`src/compliance/`. The **only** dependency on the host app is the shared axios
instance imported in [`api.js`](./api.js).

## Wire it into a host app (3 lines)

1. **Routes** — in your router, spread the module routes (each is `{ path, component }`):
   ```jsx
   import { complianceRoutes } from "./compliance/routes";
   // ...complianceRoutes.map(r => ({ path: r.path, element: wrap(r.component) }))
   ```
2. **Sidebar** — add links to `/compliance`, `/compliance/field-studio`,
   `/compliance/plant-requirements`.
3. **API base** — point [`api.js`](./api.js)'s axios import at your project's
   configured axios (base URL + auth). Backend must expose `/compliance/*`
   (see `Minda_backend/src/compliance`).

## Structure
- `api.js` – all server calls (the single host touch-point)
- `constants.js` – field types, status colours, helpers
- `hooks/` – react-query hooks (register, fields, categories, plant reqs, masters, form-config)
- `components/` – `DynamicComplianceForm`, `FieldInput`, `ComplianceDrawer`, `ViewCompliance`, `StatCards`, `StatusBadge`
- `pages/` – `ComplianceDashboard`, `ComplianceFieldStudio`, `PlantRequirements`
- `routes.jsx` – the route list the host spreads

## How the dynamic form works
`ComplianceFieldStudio` lets an admin define fields (label, input type, dropdown
options, required/important, order). `/compliance/form-config?plant_id=` returns
the active fields + the categories allowed for that plant. `DynamicComplianceForm`
renders those fields and posts a `FormData`. System fields map to real columns;
custom fields are stored server-side in a JSON blob and shown here automatically.
