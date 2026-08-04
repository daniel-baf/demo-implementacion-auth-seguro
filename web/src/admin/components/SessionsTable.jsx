import {
  Button,
  Card,
  CardContent,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TableContainer,
  Typography,
} from '@mui/material';
import { pastel } from '../../shared/theme.js';
import RecordCard from '../../shared/components/RecordCard.jsx';

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '—');
const short = (s, n = 40) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '—');

function StatusChip({ active }) {
  return (
    <Chip
      size="small"
      label={active ? 'ACTIVA' : 'REVOCADA'}
      sx={{ backgroundColor: active ? pastel.lime : pastel.coral }}
    />
  );
}

export default function SessionsTable({ sessions, onRevoke }) {
  return (
    <Card sx={{ backgroundColor: pastel.cream }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Typography variant="h5" sx={{ mb: 2 }}>
          Sesiones (refresh tokens)
        </Typography>

        {/* Cards below sm, the six-column table from sm up. See RecordCard. */}
        <Stack spacing={1.25} sx={{ display: { xs: 'flex', sm: 'none' } }}>
          {sessions.map((s) => (
            <RecordCard
              key={s.id}
              title={s.username}
              badge={<StatusChip active={s.active} />}
              fields={[
                // The full UA string is given room to wrap here rather than
                // being truncated: on a phone this is the only way to tell two
                // of your own sessions apart before revoking one.
                { label: 'Dispositivo', value: s.user_agent || '—' },
                { label: 'Creada', value: fmt(s.created_at) },
                { label: 'Ultimo uso', value: fmt(s.last_used_at) },
              ]}
              actions={
                Boolean(s.active) && (
                  <Button size="small" color="error" onClick={() => onRevoke(s.id)}>
                    Revocar
                  </Button>
                )
              }
            />
          ))}
        </Stack>

        <TableContainer sx={{ overflowX: 'auto', display: { xs: 'none', sm: 'block' } }}>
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
                    <StatusChip active={s.active} />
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
