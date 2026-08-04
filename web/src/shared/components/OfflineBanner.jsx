import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';

/**
 * The service worker serves the app shell offline, but every API call is
 * deliberately uncached (see the runtimeCaching notes in vite.config.js), so a
 * dropped connection turns each action into an opaque "no se pudo cargar".
 * This says why, once, instead of leaving the user to guess.
 */
export default function OfflineBanner() {
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <Box
      role="status"
      sx={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        // Standalone on iOS paints under the status bar, so the strip needs the
        // inset or its text lands behind the clock.
        pt: 'env(safe-area-inset-top, 0px)',
        zIndex: (t) => t.zIndex.snackbar + 1,
        bgcolor: 'warning.light',
        color: 'warning.dark',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, py: 0.75, px: 2 }}>
        <CloudOffOutlinedIcon sx={{ fontSize: 16 }} />
        <Typography variant="body2" sx={{ fontWeight: 500 }}>
          Sin conexion — no podras votar ni iniciar sesion
        </Typography>
      </Box>
    </Box>
  );
}
