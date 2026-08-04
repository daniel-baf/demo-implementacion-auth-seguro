import {
  Button,
  Card,
  CardContent,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Typography,
} from '@mui/material';
import { pastel } from '../../shared/theme.js';

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '—');
const short = (s, n = 40) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '—');

export default function SessionsTable({ sessions, onRevoke }) {
  return (
    <Card sx={{ backgroundColor: pastel.cream }}>
      <CardContent sx={{ p: 3 }}>
        <Typography variant="h5" sx={{ mb: 2 }}>
          Sesiones (refresh tokens)
        </Typography>
        <TableContainer sx={{ overflowX: 'auto' }}>
        <Table sx={{ minWidth: 840 }}>
          <TableHead>
            <TableRow>
              <TableCell>Usuario</TableCell>
              <TableCell>Dispositivo</TableCell>
              <TableCell>Creada</TableCell>
              <TableCell>Ultimo uso</TableCell>
              <TableCell>Estado</TableCell>
              <TableCell></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sessions.map((s) => (
              <TableRow key={s.id} sx={{ opacity: s.active ? 1 : 0.55 }}>
                <TableCell sx={{ fontWeight: 700 }}>{s.username}</TableCell>
                <TableCell>{short(s.user_agent)}</TableCell>
                <TableCell>{fmt(s.created_at)}</TableCell>
                <TableCell>{fmt(s.last_used_at)}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={s.active ? 'ACTIVA' : 'REVOCADA'}
                    sx={{ backgroundColor: s.active ? pastel.lime : pastel.coral }}
                  />
                </TableCell>
                <TableCell>
                  {Boolean(s.active) && (
                    <Button size="small" color="error" onClick={() => onRevoke(s.id)}>
                      Revocar
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        </TableContainer>
      </CardContent>
    </Card>
  );
}
