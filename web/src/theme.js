import { createTheme } from '@mui/material/styles';

const INK = '#0D0D0D';

export const pastel = {
  lavender: '#A694F7',
  peach: '#FFC97E',
  lime: '#B8F25E',
  pink: '#FFA8D2',
  coral: '#FF6B4A',
  blue: '#9EC5F8',
  cream: '#FFF6E9',
  white: '#FFFFFF',
};

// Neobrutalism: thick ink borders, hard offset shadows (no blur), flat
// pastel surfaces, heavy display type. Buttons physically "sink" on click.
export const theme = createTheme({
  palette: {
    background: { default: pastel.lavender, paper: pastel.white },
    primary: { main: INK, contrastText: pastel.white },
    secondary: { main: pastel.pink, contrastText: INK },
    error: { main: pastel.coral, contrastText: INK },
    success: { main: pastel.lime, contrastText: INK },
    info: { main: pastel.blue, contrastText: INK },
    warning: { main: pastel.peach, contrastText: INK },
    text: { primary: INK },
  },
  typography: {
    fontFamily: '"Space Grotesk", system-ui, sans-serif',
    h1: { fontFamily: '"Archivo Black", sans-serif', letterSpacing: '-0.02em' },
    h2: { fontFamily: '"Archivo Black", sans-serif', letterSpacing: '-0.02em' },
    h3: { fontFamily: '"Archivo Black", sans-serif', letterSpacing: '-0.01em' },
    h4: { fontFamily: '"Archivo Black", sans-serif' },
    h5: { fontFamily: '"Archivo Black", sans-serif' },
    h6: { fontFamily: '"Archivo Black", sans-serif' },
    button: { textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' },
  },
  shape: { borderRadius: 20 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: pastel.lavender },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          border: `3px solid ${INK}`,
          borderRadius: 999,
          padding: '10px 24px',
          boxShadow: `4px 4px 0 ${INK}`,
          transition: 'transform 120ms ease, box-shadow 120ms ease',
          '&:hover': {
            transform: 'translate(-2px, -2px)',
            boxShadow: `6px 6px 0 ${INK}`,
          },
          '&:active': {
            transform: 'translate(2px, 2px)',
            boxShadow: `0 0 0 ${INK}`,
          },
          '&.Mui-disabled': {
            border: `3px solid ${INK}55`,
            color: `${INK}88`,
            boxShadow: 'none',
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          border: `3px solid ${INK}`,
          borderRadius: 24,
          boxShadow: `6px 6px 0 ${INK}`,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          border: `3px solid ${INK}`,
          borderRadius: 20,
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: pastel.white,
          borderRadius: 16,
          '& fieldset': { border: `3px solid ${INK}` },
          '&:hover fieldset': { border: `3px solid ${INK} !important` },
          '&.Mui-focused fieldset': { border: `3px solid ${INK} !important` },
          '&.Mui-focused': { boxShadow: `4px 4px 0 ${INK}` },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: {
        root: { fontWeight: 700, '&.Mui-focused': { color: INK } },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          border: `3px solid ${INK}`,
          borderRadius: 999,
          fontWeight: 700,
          boxShadow: `3px 3px 0 ${INK}`,
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          border: `3px solid ${INK}`,
          borderRadius: 16,
          boxShadow: `4px 4px 0 ${INK}`,
          fontWeight: 500,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottom: `2px solid ${INK}` },
        head: { fontFamily: '"Archivo Black", sans-serif', fontSize: '0.85rem' },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: pastel.cream,
          color: INK,
          borderBottom: `3px solid ${INK}`,
          boxShadow: 'none',
        },
      },
    },
  },
});
