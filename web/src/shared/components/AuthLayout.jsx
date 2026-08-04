import { Box } from '@mui/material';

/**
 * The full-screen wrapper every unauthenticated screen sits in.
 *
 * Login, Register, Recover and Enroll each carried their own copy of this Box;
 * they are shared here for the same reason FaceScanner is, so the four cannot
 * drift apart on the details below.
 *
 * - `100dvh` rather than `100vh`, which on mobile Safari/Chrome measures the
 *   viewport with the URL bar hidden and so leaves the page scrollable by the
 *   height of a bar that is still on screen.
 * - Safe-area insets on all four sides, because index.html opts into
 *   `viewport-fit=cover` and the card would otherwise sit under the notch or
 *   the home indicator once the app is installed.
 * - `minHeight` with a top-aligned grid past the breakpoint where a tall form
 *   (Register) stops fitting: centring a card taller than the viewport clips
 *   its top out of reach.
 */
export default function AuthLayout({ children }) {
  return (
    <Box
      sx={{
        minHeight: '100dvh',
        display: 'grid',
        justifyItems: 'center',
        // `safe center` degrades to start-alignment instead of centring once
        // the card outgrows the viewport, which is what keeps the top of the
        // long Register form scrollable rather than clipped above the fold.
        alignContent: 'safe center',
        pl: { xs: 'calc(12px + env(safe-area-inset-left, 0px))', sm: 'calc(16px + env(safe-area-inset-left, 0px))' },
        pr: { xs: 'calc(12px + env(safe-area-inset-right, 0px))', sm: 'calc(16px + env(safe-area-inset-right, 0px))' },
        pt: 'calc(16px + env(safe-area-inset-top, 0px))',
        pb: 'calc(16px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      {children}
    </Box>
  );
}
