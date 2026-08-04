import {
  Box,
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

function RoleChip({ role }) {
  return (
    <Chip
      size="small"
      label={role}
      sx={{ backgroundColor: role === 'admin' ? pastel.coral : pastel.white }}
    />
  );
}

function CandidateChip({ isCandidate }) {
  return (
    <Chip
      size="small"
      label={isCandidate ? 'SI' : 'NO'}
      sx={{ backgroundColor: isCandidate ? pastel.lime : pastel.white }}
    />
  );
}

export default function UsersTable({ users, onReload, onToggleCandidate, onRevokeAll }) {
  return (
    <Card sx={{ backgroundColor: pastel.cream, mb: 4 }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5">Usuarios y candidatos</Typography>
          <Button onClick={onReload} sx={{ backgroundColor: pastel.white }}>
            Recargar
          </Button>
        </Box>

        {/* Cards below sm, the eight-column table from sm up. See RecordCard for
            why the shared horizontal scroller was not good enough on a phone. */}
        <Stack spacing={1.25} sx={{ display: { xs: 'flex', sm: 'none' } }}>
          {users.map((u) => (
            <RecordCard
              key={u.id}
              title={u.username}
              badge={<RoleChip role={u.role} />}
              fields={[
                { label: 'Departamento', value: u.department },
                { label: 'MFA', value: u.mfa_methods || '—' },
                { label: 'Candidato', value: <CandidateChip isCandidate={u.is_candidate} /> },
                { label: 'Sesiones activas', value: u.active_sessions },
              ]}
              actions={
                <>
                  <Button
                    size="small"
                    color={u.is_candidate ? 'warning' : 'success'}
                    onClick={() => onToggleCandidate(u.id, u.username)}
                  >
                    {u.is_candidate ? 'Quitar candidato' : 'Hacer candidato'}
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    disabled={u.active_sessions === 0}
                    onClick={() => onRevokeAll(u.id, u.username)}
                  >
                    Revocar todas
                  </Button>
                </>
              }
            />
          ))}
        </Stack>

        <TableContainer sx={{ overflowX: 'auto', display: { xs: 'none', sm: 'block' } }}>
          <Table sx={{ minWidth: 880 }}>
            <TableHead>
              <TableRow>
                <TableCell>Usuario</TableCell>
                <TableCell>Rol</TableCell>
                <TableCell>Depto</TableCell>
                <TableCell>MFA</TableCell>
                <TableCell>Candidato</TableCell>
                <TableCell>Sesiones</TableCell>
                <TableCell></TableCell>
                <TableCell></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell sx={{ fontWeight: 700 }}>{u.username}</TableCell>
                  <TableCell>
                    <RoleChip role={u.role} />
                  </TableCell>
                  <TableCell>{u.department}</TableCell>
                  <TableCell>{u.mfa_methods}</TableCell>
                  <TableCell>
                    <CandidateChip isCandidate={u.is_candidate} />
                  </TableCell>
                  <TableCell>{u.active_sessions}</TableCell>
                  <TableCell>
                    <Button
                      size="small"
                      color={u.is_candidate ? 'warning' : 'success'}
                      onClick={() => onToggleCandidate(u.id, u.username)}
                    >
                      {u.is_candidate ? 'Quitar candidato' : 'Hacer candidato'}
                    </Button>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="small"
                      color="error"
                      disabled={u.active_sessions === 0}
                      onClick={() => onRevokeAll(u.id, u.username)}
                    >
                      Revocar todas
                    </Button>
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
