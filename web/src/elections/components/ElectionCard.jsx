import { Card, CardContent, Box, Chip, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';

export default function ElectionCard({ election, onClick }) {
  return (
    <Card sx={{ backgroundColor: election.status === 'active' ? pastel.cream : pastel.white, cursor: 'pointer' }}
      onClick={onClick}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
          <Chip size="small" label={election.status === 'active' ? 'ACTIVA' : 'CERRADA'}
            sx={{ backgroundColor: election.status === 'active' ? pastel.lime : pastel.coral }} />
          <Chip size="small" label={election.department} sx={{ backgroundColor: pastel.blue }} />
          <Chip size="small" label={`${election.totalVotes} votos`} sx={{ backgroundColor: pastel.white }} />
        </Box>
        <Typography variant="h5">{election.title}</Typography>
        {election.description && <Typography variant="body2" sx={{ mt: 1 }}>{election.description}</Typography>}
        {election.hasVoted && <Chip label="YA VOTASTE" size="small" sx={{ mt: 1, backgroundColor: pastel.peach }} />}
      </CardContent>
    </Card>
  );
}
