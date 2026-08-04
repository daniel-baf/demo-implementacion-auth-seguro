import { Box, Paper, Typography } from '@mui/material';

/**
 * One table row, re-laid-out as a card for narrow screens.
 *
 * The admin tables are 6-8 columns wide and were given a `minWidth` plus a
 * horizontal scroller, which technically fits on a phone but hides half the
 * columns off-screen and makes the row actions unreachable without panning.
 * Below `sm` each row renders through this instead: the identifying field as a
 * heading, the rest as labelled pairs, and the actions full-width at the
 * bottom where they can actually be tapped.
 *
 * @param title    the row's identifying value (username, election title, ...)
 * @param badge    optional trailing element, typically a status Chip
 * @param fields   [{ label, value }] — falsy entries are skipped by the caller
 * @param actions  optional node rendered as a full-width footer
 */
export default function RecordCard({ title, badge, fields = [], actions }) {
  return (
    <Paper
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        p: 1.75,
        display: 'grid',
        gap: 1.25,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="h6" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {title}
        </Typography>
        {badge}
      </Box>

      {fields.length > 0 && (
        <Box sx={{ display: 'grid', gap: 0.5 }}>
          {fields.map((field) => (
            <Box
              key={field.label}
              sx={{ display: 'flex', justifyContent: 'space-between', gap: 2, alignItems: 'baseline' }}
            >
              <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>
                {field.label}
              </Typography>
              <Typography
                variant="body2"
                sx={{ fontWeight: 500, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}
              >
                {field.value}
              </Typography>
            </Box>
          ))}
        </Box>
      )}

      {actions && (
        <Box
          sx={{
            display: 'grid',
            gap: 1,
            // Full-width targets: a 44px row is the smallest comfortable tap
            // area, and stacking beats squeezing two buttons onto one line.
            '& .MuiButton-root': { width: '100%', minHeight: 44 },
          }}
        >
          {actions}
        </Box>
      )}
    </Paper>
  );
}
