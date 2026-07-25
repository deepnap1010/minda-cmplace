# Compliance Module — Setup Guide

This project now includes the **Compliance Management module** (backend `Minda_backend/src/compliance/`, frontend `Minda_frontend/src/compliance/`). It is self-contained: all its tables are created and seeded by one npm script — no manual SQL needed.

## What you get

- **Compliance Dashboard** (`/compliance`) — 8 category forms (Form A–H), stats, "New Category Form", WordPress-style "Add Compliance" builder.
- **Sub-category catalog** — 85 pre-seeded compliance definitions (A1…H11) from the JPM compliance manual, each with its own independent 15-field form.
- **Field Studio** (`/compliance/field-studio`) — Category ▸ Sub-category ▸ Fields tree. Add / edit / delete any field with scope: one sub-category, a whole category, everywhere, or a hand-picked set.
- **Plant Requirements** (`/compliance/plant-requirements`) — assign sub-categories (A1, A2…) per plant.
- **My Plant Compliance** (`/compliance/my-plant`) — plant users fill their assigned compliances (multi-step form, certificate upload: PDF/JPG/JPEG/PNG, max 10 MB, certificate required, non-expirable toggle).
- **Real-time expiry alerts** — a background worker sweeps every 8 hours and notifies each plant's head (HOD / plant-admin) via the header bell when a certificate enters its alert window (default 30 days, configurable per sub-category in Field Studio).

## Setup on a new machine

### 1. Prerequisites
- Node.js 18+ and npm
- SQL Server reachable with the credentials in `Minda_backend/.env`
  (edit `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` for this machine)

### 2. Install dependencies
```bash
cd Minda_backend
npm install

cd ../Minda_frontend
npm install
```

### 3. Create tables + prefill ALL compliance data (one command)
```bash
cd Minda_backend
npm run compliance:seed
```
This is idempotent (safe to re-run) and does everything:
- creates the 4 compliance tables (`compliances`, `compliance_categories`, `compliance_fields`, `compliance_plant_requirements`) and patches any missing columns
- seeds **8 categories** (Form A–H)
- seeds **85 sub-category definitions** with stable form ids (A1, A2 … H11)
- materializes **1275 fields** (an independent 15-field set per sub-category)
- applies defaults: certificate required everywhere, file rules (PDF/JPG/JPEG/PNG · 10 MB), has-expiry toggles, 30-day expiry alert windows

Expected output ends with `compliances table now has ~85+ rows`.

> The rest of the app's tables are provisioned the same way as before (the existing `npm run …-setup` scripts / your current DB). The compliance seed only touches compliance tables plus one new notification type.

### 4. Run
```bash
# terminal 1
cd Minda_backend
npm run dev        # or: npm start

# terminal 2
cd Minda_frontend
npm run dev
```

### 5. First login
- Log in as a **super admin** → the "Compliance" group appears in the sidebar with all four pages.
- To give a normal user access: **User Role → create/edit a role** → grant paths from the **"Compliance Module"** permission block (`/compliance`, `/compliance/my-plant`, `/compliance/field-studio`, `/compliance/plant-requirements`) and assign the role.
- For plant users to fill compliances they need a plant set (`employee_plant`); expiry alerts go to that plant's users flagged `is_hod` or `is_plant_admin`.

## Where the module hooks into the host (7 touch points)

| File | Change |
|---|---|
| `Minda_backend/src/routes.js` | mounts `/api/v1/compliance` |
| `Minda_backend/src/server.js` | starts the expiry-alert worker (every 8 h) |
| `Minda_backend/src/models/notification.modal.js` | adds `compliance_expiry` notification type |
| `Minda_backend/package.json` | `compliance:setup` / `compliance:seed` scripts |
| `Minda_frontend/src/routes/AppRoute.jsx` | registers the module's routes |
| `Minda_frontend/src/Components/Sidebar.jsx` | "Compliance" menu group |
| `Minda_frontend/src/config/permissions.js` | "Compliance Module" permission block |

Everything else lives inside the two `src/compliance/` folders (plus 6 images in `Minda_frontend/public/`). Certificate uploads are stored via the host's existing multer config under the backend uploads folder.

## Troubleshooting

- **`Invalid column name …` on login or elsewhere** — your DB predates some host feature. Run the relevant `npm run …-setup` scripts listed in `Minda_backend/package.json` (they are idempotent), then retry.
- **Compliance pages 404 / blank** — hard-refresh after the first build; confirm the frontend dev server restarted after `npm install`.
- **No expiry notifications** — the worker starts ~20 s after boot and then every 8 h. For an immediate test: `POST /api/v1/compliance/alerts/scan` (authorized session) or save a certificate whose expiry is inside the alert window; ensure the plant has a user with `is_hod` or `is_plant_admin`.
