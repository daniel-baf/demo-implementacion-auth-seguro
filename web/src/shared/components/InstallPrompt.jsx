import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Box, Button, ClickAwayListener, Fab, Fade, IconButton, Paper, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import InstallMobileOutlinedIcon from '@mui/icons-material/InstallMobileOutlined';
import IosShareOutlinedIcon from '@mui/icons-material/IosShareOutlined';

/** True once the app is running from the home screen rather than a browser tab. */
function isInstalled() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    // iOS never implemented the display-mode query for home-screen apps.
    window.navigator.standalone === true
  );
}

/**
 * iOS has no `beforeinstallprompt` — Safari only installs through the share
 * sheet — so those users get instructions instead of a one-tap install.
 * iPadOS 13+ reports a desktop Mac UA, hence the touch-point check.
 */
function isIos() {
  const ua = navigator.userAgent;
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)
  );
}

/**
 * Offers to install the app from a floating bubble.
 *
 * This started as a full-width banner across the bottom of the screen, which
 * on a phone covered the last row of whatever was underneath it — on the login
 * screen, the "crear cuenta" and "olvide mi contrasena" links. A bubble asks
 * for the same thing without taking a band of usable space away from the page,
 * and the explanation moves into the panel it opens on tap.
 *
 * The bubble itself is not dismissable: closing the panel with its × only
 * collapses the panel and leaves the button, so the offer stays reachable
 * instead of being spent on one accidental tap. Nothing is persisted — the
 * only things that retire the bubble are an actual install and the browser no
 * longer considering the app installable.
 */
export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [iosEligible, setIosEligible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { pathname } = useLocation();

  // This lives above <Routes>, so it survives navigation — and so did an open
  // panel, which then sat on top of the screen the user had just moved to.
  useEffect(() => {
    setExpanded(false);
  }, [pathname]);

  useEffect(() => {
    if (isInstalled()) return undefined;

    function onBeforeInstallPrompt(event) {
      // Without this the browser shows its own mini-infobar and the event's
      // prompt() becomes unusable later.
      event.preventDefault();
      setDeferredPrompt(event);
    }

    // Clears the bubble the moment the install completes, so it does not hang
    // around in the tab the user installed from.
    function onInstalled() {
      setDeferredPrompt(null);
      setIosEligible(false);
      setExpanded(false);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    // Delayed on purpose: asking someone to install before they have seen a
    // single screen is the fastest way to get dismissed for good.
    const iosTimer = isIos() ? setTimeout(() => setIosEligible(true), 4000) : null;

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      if (iosTimer) clearTimeout(iosTimer);
    };
  }, []);

  async function handleInstall() {
    if (!deferredPrompt) return;
    setExpanded(false);
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    // Cleared whatever the answer was, because the event is single-use: a
    // second prompt() on it throws. Declining is not remembered anywhere, so
    // the bubble comes back as soon as the browser re-fires the event.
    setDeferredPrompt(null);
  }

  const canInstall = Boolean(deferredPrompt);
  if (!canInstall && !iosEligible) return null;

  return (
    <ClickAwayListener onClickAway={() => setExpanded(false)}>
      <Box
        sx={{
          position: 'fixed',
          // Clears the mobile bottom navigation and the home indicator. Auth
          // screens have no bottom bar, where this just reads as a wider margin.
          bottom: {
            xs: 'calc(56px + env(safe-area-inset-bottom, 0px) + 16px)',
            sm: 'calc(env(safe-area-inset-bottom, 0px) + 24px)',
          },
          right: 'calc(env(safe-area-inset-right, 0px) + 16px)',
          zIndex: (t) => t.zIndex.speedDial,
          display: 'grid',
          justifyItems: 'end',
          gap: 1,
        }}
      >
        <Fade in={expanded} unmountOnExit>
          <Paper
            elevation={0}
            sx={{
              p: 1.75,
              width: 268,
              maxWidth: 'calc(100vw - 32px)',
              bgcolor: 'background.paper',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="h6" sx={{ mb: 0.5 }}>
                  Instala Voto Seguro
                </Typography>
                {canInstall ? (
                  <>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>
                      Accede mas rapido y usalo a pantalla completa, sin barra del navegador.
                    </Typography>
                    <Button variant="contained" size="small" onClick={handleInstall}>
                      Instalar
                    </Button>
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Toca <strong>Compartir</strong> y luego{' '}
                    <strong>Anadir a pantalla de inicio</strong>.
                  </Typography>
                )}
              </Box>
              <IconButton
                aria-label="Cerrar"
                onClick={() => setExpanded(false)}
                size="small"
                sx={{ color: 'text.secondary', flexShrink: 0, mt: -0.5, mr: -0.5 }}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </Box>
          </Paper>
        </Fade>

        <Fab
          color="primary"
          size="medium"
          // Deliberately stable rather than flipping to "Cerrar" when open:
          // the panel's own × already carries that label, and two buttons
          // announcing "Cerrar" gave screen readers no way to tell them apart.
          // aria-expanded is what conveys the open/closed state.
          aria-label="Instalar la aplicacion"
          aria-expanded={expanded}
          // The bubble only ever toggles the panel; the install itself is a
          // labelled button inside it. Installing straight from the bubble
          // would fire a system dialog off an unlabelled icon.
          onClick={() => setExpanded((prev) => !prev)}
        >
          {canInstall ? (
            <InstallMobileOutlinedIcon fontSize="small" />
          ) : (
            <IosShareOutlinedIcon fontSize="small" />
          )}
        </Fab>
      </Box>
    </ClickAwayListener>
  );
}
