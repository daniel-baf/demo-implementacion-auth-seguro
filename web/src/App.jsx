import { Navigate, Route, Routes } from 'react-router-dom';
import { authRoutes } from './auth/routes.jsx';
import { electionsRoutes } from './elections/routes.jsx';
import { settingsRoutes } from './settings/routes.jsx';
import { adminRoutes } from './admin/routes.jsx';

/** Each module owns its own routes; this file only composes them. */
export default function App() {
  return (
    <Routes>
      {authRoutes}
      {electionsRoutes}
      {settingsRoutes}
      {adminRoutes}
      <Route path="*" element={<Navigate to="/elecciones" replace />} />
    </Routes>
  );
}
