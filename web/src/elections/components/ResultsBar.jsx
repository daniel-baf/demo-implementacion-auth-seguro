import { Box, LinearProgress, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';

export default function ResultsBar({ candidate, votes, total, color }) {
  const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography fontWeight={700}>@{candidate}</Typography>
        <Typography fontWeight={700}>{votes} voto{votes !== 1 ? 's' : ''} ({pct}%)</Typography>
      </Box>
      <LinearProgress variant="determinate" value={pct}
        sx={{ height: 20, borderRadius: 10, border: '1px solid', borderColor: 'divider', backgroundColor: pastel.white,
          '& .MuiLinearProgress-bar': { backgroundColor: color, borderRadius: 10 } }} />
    </Box>
  );
}
