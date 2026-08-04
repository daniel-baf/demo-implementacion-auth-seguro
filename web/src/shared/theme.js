import { createTheme } from '@mui/material/styles';

const INK_LIGHT = '#1F1E1B';
const INK_DARK = '#ECE9E2';

// Kept for backwards compatibility with legacy components that still import `pastel`.
export const pastel = {
  lavender: 'var(--surface-muted)',
  peach: 'var(--surface-page)',
  lime: 'var(--tone-success-soft)',
  pink: 'var(--surface-muted)',
  coral: 'var(--tone-error-soft)',
  blue: 'var(--tone-primary-soft)',
  cream: 'var(--surface-paper)',
  white: 'var(--surface-paper)',
};

function getTokens(mode) {
  const isDark = mode === 'dark';

  return {
    mode,
    background: isDark
      ? { default: '#171A1F', paper: '#1F2329' }
      : { default: '#F6F4EF', paper: '#FFFFFF' },
    surfaceMuted: { main: isDark ? '#262B32' : '#F0EDE6' },
    primary: isDark
      ? { main: '#7AAEE8', light: '#23394F', dark: '#5A8DC7', contrastText: '#08131F' }
      : { main: '#1B5FAE', light: '#E5F0FB', dark: '#123F73', contrastText: '#FFFFFF' },
    success: isDark
      ? { main: '#69B682', light: '#203327', dark: '#4F9568', contrastText: '#07140A' }
      : { main: '#2E7D46', light: '#E5F3E8', dark: '#1E5230', contrastText: '#FFFFFF' },
    warning: isDark
      ? { main: '#D7A56A', light: '#3D2E1D', dark: '#B78445', contrastText: '#201408' }
      : { main: '#B8722A', light: '#FBEEDD', dark: '#7C4D1C', contrastText: '#FFFFFF' },
    error: isDark
      ? { main: '#E18980', light: '#3E221E', dark: '#C1655B', contrastText: '#220B08' }
      : { main: '#C0392B', light: '#FBE7E4', dark: '#7C241A', contrastText: '#FFFFFF' },
    info: isDark
      ? { main: '#A7ACB5', light: '#2C3139', dark: '#878D98', contrastText: '#0A0D12' }
      : { main: '#6B6A63', light: '#F0EDE6', dark: '#4A4944', contrastText: '#FFFFFF' },
    secondary: isDark
      ? { main: '#A7ACB5', light: '#2C3139', dark: '#878D98', contrastText: '#0A0D12' }
      : { main: '#6B6A63', light: '#F0EDE6', dark: '#4A4944', contrastText: '#FFFFFF' },
    divider: isDark ? '#333A44' : '#E4E1D8',
    text: {
      primary: isDark ? INK_DARK : INK_LIGHT,
      secondary: isDark ? '#B7B4AB' : '#6B6A63',
      disabled: isDark ? '#7E847E' : '#9C9A91',
    },
    ink: isDark ? INK_DARK : INK_LIGHT,
    selection: isDark ? 'rgba(122, 174, 232, 0.25)' : 'rgba(27, 95, 174, 0.16)',
    field: {
      border: isDark ? '#414854' : '#D7D3C9',
      borderHover: isDark ? '#5A6371' : '#C8C3B7',
      focusRing: isDark ? 'rgba(122, 174, 232, 0.22)' : 'rgba(27, 95, 174, 0.14)',
      background: isDark ? '#1D2127' : '#FFFFFF',
    },
    nav: {
      drawerBg: isDark ? '#171A1F' : '#F6F4EF',
      bottomBg: isDark ? '#1B1F25' : '#FFFFFF',
      appBarBg: isDark ? '#1B1F25' : '#FFFFFF',
    },
  };
}

export function createAppTheme(mode = 'light') {
  const t = getTokens(mode);

  return createTheme({
    spacing: 8,
    palette: {
      mode: t.mode,
      background: t.background,
      surfaceMuted: t.surfaceMuted,
      primary: t.primary,
      success: t.success,
      warning: t.warning,
      error: t.error,
      info: t.info,
      secondary: t.secondary,
      divider: t.divider,
      text: t.text,
    },
    typography: {
      fontFamily: '"IBM Plex Sans", "Segoe UI", sans-serif',
      h1: { fontSize: '2rem', lineHeight: 1.2, fontWeight: 500, letterSpacing: '-0.01em' },
      h2: { fontSize: '1.75rem', lineHeight: 1.25, fontWeight: 500, letterSpacing: '-0.01em' },
      h3: { fontSize: '1.375rem', lineHeight: 1.3, fontWeight: 500 },
      h4: { fontSize: '1.25rem', lineHeight: 1.35, fontWeight: 500 },
      h5: { fontSize: '1.125rem', lineHeight: 1.35, fontWeight: 500 },
      h6: { fontSize: '0.9375rem', lineHeight: 1.35, fontWeight: 500 },
      body1: { fontSize: '0.9375rem', lineHeight: 1.55, fontWeight: 400 },
      body2: { fontSize: '0.8125rem', lineHeight: 1.5, fontWeight: 400 },
      caption: { fontSize: '0.75rem', lineHeight: 1.45, fontWeight: 400 },
      overline: {
        fontSize: '0.75rem',
        lineHeight: 1.45,
        fontWeight: 500,
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color: t.text.secondary,
      },
      button: { textTransform: 'none', fontSize: '0.875rem', fontWeight: 500, letterSpacing: '0.01em' },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            '--surface-page': t.background.default,
            '--surface-paper': t.background.paper,
            '--surface-muted': t.surfaceMuted.main,
            '--tone-primary-soft': t.primary.light,
            '--tone-success-soft': t.success.light,
            '--tone-error-soft': t.error.light,
            backgroundColor: 'var(--surface-page)',
            color: t.ink,
            WebkitFontSmoothing: 'antialiased',
            textRendering: 'optimizeLegibility',
          },
          '::selection': { backgroundColor: t.selection },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: ({ ownerState }) => ({
            borderRadius: 8,
            padding: '8px 14px',
            minWidth: 0,
            boxShadow: 'none',
            border: ownerState.variant === 'contained' ? '1px solid transparent' : `1px solid ${t.divider}`,
            transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease',
            color: ownerState.variant === 'contained' ? undefined : t.ink,
            '&:hover':
              ownerState.variant === 'contained'
                ? { borderColor: 'transparent', boxShadow: 'none' }
                : {
                    borderColor: t.mode === 'dark' ? '#4B5360' : '#C3BFB3',
                    backgroundColor: t.mode === 'dark' ? '#222830' : '#F8F6F1',
                    color: t.ink,
                  },
            '&:active': { boxShadow: 'none' },
            // 8px of vertical padding leaves a ~34px button — fine for a
            // cursor, under the ~44px a fingertip needs. Scoped to coarse
            // pointers so desktop density is untouched.
            '@media (pointer: coarse)': { minHeight: 44 },
            '&.Mui-disabled': {
              border: `1px solid ${t.mode === 'dark' ? '#353C47' : '#E1DDD3'}`,
              color: t.text.disabled,
              backgroundColor: t.mode === 'dark' ? '#1C2128' : '#F7F5F0',
              boxShadow: 'none',
            },
          }),
          outlinedPrimary: {
            borderColor: t.mode === 'dark' ? '#345171' : '#C6D8EE',
            color: t.primary.main,
            '&:hover': {
              borderColor: t.mode === 'dark' ? '#466A90' : '#9FC0E3',
              backgroundColor: t.mode === 'dark' ? '#202D3B' : '#F4F8FD',
            },
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            border: `1px solid ${t.divider}`,
            borderRadius: 12,
            backgroundColor: t.background.paper,
            boxShadow: 'none',
          },
        },
      },
      MuiCardContent: {
        styleOverrides: {
          root: {
            padding: '24px',
            '&:last-child': { paddingBottom: '24px' },
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            border: `1px solid ${t.divider}`,
            borderRadius: 12,
            boxShadow: 'none',
          },
        },
      },
      MuiTextField: {
        defaultProps: {
          variant: 'outlined',
          size: 'medium',
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: t.field.background,
            borderRadius: 12,
            '& fieldset': { border: `1px solid ${t.field.border}` },
            '&:hover fieldset': { border: `1px solid ${t.field.borderHover} !important` },
            '&.Mui-focused fieldset': { border: `1px solid ${t.primary.main} !important` },
            '&.Mui-focused': { boxShadow: `0 0 0 3px ${t.field.focusRing}` },
          },
        },
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            fontWeight: 500,
            color: t.text.secondary,
            '&.Mui-focused': { color: t.primary.main },
          },
        },
      },
      MuiFormHelperText: {
        styleOverrides: {
          root: {
            marginTop: 6,
            fontSize: '0.75rem',
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            border: `1px solid ${t.mode === 'dark' ? '#4A515E' : '#DAD6CB'}`,
            borderRadius: 8,
            fontWeight: 500,
            height: 28,
            boxShadow: 'none',
          },
          // Only the interactive ones grow: a 28px chip is a fine *label*, but
          // the DB Inspector's table pickers are buttons wearing a chip and
          // need a real tap target.
          clickable: {
            '@media (pointer: coarse)': { height: 36 },
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            '@media (pointer: coarse)': { minWidth: 44, minHeight: 44 },
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            border: `1px solid ${t.divider}`,
            borderRadius: 12,
            boxShadow: 'none',
            fontWeight: 500,
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottom: `1px solid ${t.divider}` },
          head: { fontWeight: 500, fontSize: '0.8125rem', color: t.text.secondary },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: t.nav.appBarBg,
            color: t.ink,
            borderBottom: `1px solid ${t.divider}`,
            boxShadow: 'none',
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            border: 'none',
            borderRight: `1px solid ${t.divider}`,
            backgroundColor: t.nav.drawerBg,
          },
        },
      },
      MuiBottomNavigation: {
        styleOverrides: {
          root: {
            borderTop: `1px solid ${t.divider}`,
            backgroundColor: t.nav.bottomBg,
          },
        },
      },
      MuiBottomNavigationAction: {
        styleOverrides: {
          root: {
            color: t.text.secondary,
            minWidth: 0,
            '&.Mui-selected': {
              color: t.primary.main,
            },
          },
        },
      },
    },
  });
}

export const theme = createAppTheme('light');
