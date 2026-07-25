import { lazy } from 'react'

// The CNG module owns its own route definitions (mirrors the backend module at
// Minda_backend/src/cng/routes). The host app (src/routes/AppRoute.jsx) imports
// `cngRoutes` and wraps each `component` in its auth + layout shell — so adding
// or changing a CNG screen never touches the host router beyond this list.
const CngDashboard = lazy(() => import('./pages/CngDashboard'))
const CngLiveProcessing = lazy(() => import('./pages/CngLiveProcessing'))
const CngMachines = lazy(() => import('./pages/CngMachines'))
const CngHistory = lazy(() => import('./pages/CngHistory'))

// [{ path, component }] — the host decides how to protect/wrap each component.
export const cngRoutes = [
  { path: '/cng/dashboard', component: CngDashboard },
  { path: '/cng/live', component: CngLiveProcessing },
  { path: '/cng/machines', component: CngMachines },
  { path: '/cng/history', component: CngHistory },
]

export default cngRoutes
