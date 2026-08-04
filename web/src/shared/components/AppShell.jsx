import { useMemo } from 'react';
import {
  Avatar,
  BottomNavigation,
  BottomNavigationAction,
  Box,
  Drawer,
  IconButton,
  Tooltip,
} from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import SecurityOutlinedIcon from '@mui/icons-material/SecurityOutlined';
import BallotOutlinedIcon from '@mui/icons-material/BallotOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import { getUser, logout } from '../api/session.js';
import { useColorMode } from '../theme-mode.jsx';

const RAIL_WIDTH = 64;

export default function AppShell({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getUser();
  const { mode, toggleMode } = useColorMode();

  const items = useMemo(
    () => [
      { id: 'elections', label: 'Elecciones', path: '/elecciones', icon: BallotOutlinedIcon },
      ...(user?.role === 'admin'
        ? [{ id: 'admin', label: 'Panel admin', path: '/admin', icon: AdminPanelSettingsOutlinedIcon }]
        : []),
      { id: 'settings', label: 'Ajustes', path: '/ajustes', icon: TuneOutlinedIcon },
    ],
    [user?.role]
  );

  const activeId = useMemo(() => {
    if (location.pathname.startsWith('/admin')) return 'admin';
    if (location.pathname.startsWith('/ajustes')) return 'settings';
    return 'elections';
  }, [location.pathname]);

  async function handleSignOut() {
    await logout();
    navigate('/login');
  }

  function go(path) {
    navigate(path);
  }

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', display: 'flex' }}>
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: 'none', sm: 'flex' },
          width: RAIL_WIDTH,
          flexShrink: 0,
          '& .MuiDrawer-paper': {
            width: RAIL_WIDTH,
            boxSizing: 'border-box',
            display: 'flex',
            alignItems: 'center',
            py: 1.5,
            px: 0.5,
          },
        }}
        PaperProps={{
          sx: {
            border: 'none',
            borderRight: '1px solid',
            borderColor: 'divider',
          },
        }}
      >
        <Avatar sx={{ bgcolor: 'primary.light', color: 'primary.main', width: 36, height: 36, mb: 2 }}>
          <SecurityOutlinedIcon fontSize="small" />
        </Avatar>

        <Box sx={{ display: 'grid', gap: 1, width: '100%', justifyItems: 'center' }}>
          {items.map((item) => {
            const Icon = item.icon;
            const active = activeId === item.id;
            return (
              <Tooltip title={item.label} placement="right" key={item.id}>
                <IconButton
                  aria-label={item.label}
                  onClick={() => go(item.path)}
                  sx={{
                    width: 44,
                    height: 44,
                    bgcolor: active ? 'primary.light' : 'transparent',
                    color: active ? 'primary.main' : 'text.secondary',
                    borderRadius: 2,
                    '&:hover': {
                      bgcolor: active ? 'primary.light' : 'action.hover',
                    },
                  }}
                >
                  <Icon fontSize="small" />
                </IconButton>
              </Tooltip>
            );
          })}
        </Box>

        <Box sx={{ mt: 'auto', display: 'grid', gap: 0.75, justifyItems: 'center' }}>
          <Tooltip title={mode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} placement="right">
            <IconButton aria-label="Cambiar tema" onClick={toggleMode} sx={{ color: 'text.secondary' }}>
              {mode === 'dark' ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Salir" placement="right">
            <IconButton aria-label="Salir" onClick={handleSignOut} sx={{ color: 'text.disabled' }}>
              <LogoutOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Drawer>

      <Box
        component="main"
        sx={{
          flex: 1,
          p: { xs: 2, sm: 2, md: 3 },
          pb: { xs: 7, sm: 2, md: 3 },
          maxWidth: '100%',
        }}
      >
        {children}
      </Box>

      <BottomNavigation
        showLabels
        value={activeId}
        onChange={(_, value) => {
          if (value === 'theme') {
            toggleMode();
            return;
          }
          if (value === 'logout') {
            handleSignOut();
            return;
          }
          const target = items.find((i) => i.id === value);
          if (target) go(target.path);
        }}
        sx={{
          display: { xs: 'flex', sm: 'none' },
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: (t) => t.zIndex.appBar,
        }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <BottomNavigationAction
              key={item.id}
              value={item.id}
              label={item.label}
              icon={<Icon fontSize="small" />}
            />
          );
        })}
        <BottomNavigationAction
          value="theme"
          label={mode === 'dark' ? 'Claro' : 'Oscuro'}
          icon={mode === 'dark' ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
        />
        <BottomNavigationAction
          value="logout"
          label="Salir"
          icon={<LogoutOutlinedIcon fontSize="small" />}
        />
      </BottomNavigation>
    </Box>
  );
}
