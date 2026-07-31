import { AppBar, Box, Button, Chip, Toolbar, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { getUser, logout } from '../api/session.js';
import { pastel } from '../theme.js';

export default function TopBar() {
  const navigate = useNavigate();
  const user = getUser();

  return (
    <AppBar position="sticky">
      <Toolbar sx={{ gap: 2 }}>
        <Typography
          variant="h6"
          sx={{ flexGrow: 1, cursor: 'pointer' }}
          onClick={() => navigate('/elecciones')}
        >
          VOTO SEGURO
        </Typography>
        {user && (
          <>
            <Chip
              label={`${user.username} · ${user.department}`}
              sx={{ backgroundColor: pastel.blue }}
            />
            <Button
              size="small"
              sx={{ backgroundColor: pastel.lime }}
              onClick={() => navigate('/ajustes')}
            >
              Ajustes
            </Button>
            {user.role === 'admin' && (
              <Button color="error" size="small" onClick={() => navigate('/admin')}>
                Panel admin
              </Button>
            )}
            <Button
              size="small"
              sx={{ backgroundColor: pastel.white }}
              onClick={async () => {
                await logout();
                navigate('/login');
              }}
            >
              Salir
            </Button>
          </>
        )}
      </Toolbar>
    </AppBar>
  );
}
