import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { IconButton, Paper, Tooltip } from '@mui/material';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { authRoutes } from './auth/routes.jsx';
import { electionsRoutes } from './elections/routes.jsx';
import { settingsRoutes } from './settings/routes.jsx';
import { adminRoutes } from './admin/routes.jsx';
import { useColorMode } from './shared/theme-mode.jsx';
import InstallPrompt from './shared/components/InstallPrompt.jsx';
import OfflineBanner from './shared/components/OfflineBanner.jsx';

function AuthThemeToggle() {
  const location = useLocation();
  const { mode, toggleMode } = useColorMode();

  const show =
    location.pathname === '/login' ||
    location.pathname === '/registro' ||
    location.pathname === '/enrolar' ||
    location.pathname === '/recuperar';

  if (!show) return null;

  return (
    <Paper
      elevation={0}
      sx={{
        position: 'fixed',
        // Offset from the inset, not the viewport edge: on a notched phone in
        // standalone mode `top: 12` puts this button behind the status bar.
        top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        right: 'calc(env(safe-area-inset-right, 0px) + 12px)',
        zIndex: (theme) => theme.zIndex.tooltip,
        border: '1px solid',
        borderColor: 'divider',
        bgcolor: 'background.paper',
      }}
    >
      <Tooltip title={mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}>
        <IconButton aria-label="Cambiar tema" onClick={toggleMode}>
          {mode === 'dark' ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
        </IconButton>
      </Tooltip>
    </Paper>
  );
}

/** Each module owns its own routes; this file only composes them. */
export default function App() {
  return (
    <>
      <OfflineBanner />
      <AuthThemeToggle />
      <InstallPrompt />
      <Routes>
        {authRoutes}
        {electionsRoutes}
        {settingsRoutes}
        {adminRoutes}
        <Route path="*" element={<Navigate to="/elecciones" replace />} />
      </Routes>
    </>
  );
}
