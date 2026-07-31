import { Box, Button, Card, CardContent, Chip, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';

export default function CandidateCard({ candidate, isConfirming, busy, onSelect, onConfirm, onCancel }) {
  return (
    <Card sx={{ backgroundColor: pastel.white }}>
      <CardContent sx={{ p: 2, textAlign: 'center' }}>
        <Typography variant="h6">@{candidate.username}</Typography>
        <Chip size="small" label={candidate.department} sx={{ mt: 1, backgroundColor: pastel.blue }} />
        <Box sx={{ mt: 2 }}>
          {isConfirming ? (
            <Box sx={{ display: 'grid', gap: 1 }}>
              <Typography fontWeight={700} color="error">Confirmar voto?</Typography>
              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                <Button variant="contained" color="success" size="small" disabled={busy} onClick={onConfirm}>Si, votar</Button>
                <Button size="small" onClick={onCancel} sx={{ backgroundColor: pastel.white }}>Cancelar</Button>
              </Box>
            </Box>
          ) : (
            <Button variant="contained" color="success" onClick={onSelect}>Votar</Button>
          )}
        </Box>
      </CardContent>
    </Card>
  );
}
