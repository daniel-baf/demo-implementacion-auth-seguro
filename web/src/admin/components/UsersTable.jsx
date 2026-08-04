import {
  Box,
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

export default function UsersTable({ users, onReload, onToggleCandidate, onRevokeAll }) {
  return (
    <Card sx={{ backgroundColor: pastel.cream, mb: 4 }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5">Usuarios y candidatos</Typography>
          <Button onClick={onReload} sx={{ backgroundColor: pastel.white }}>
            Recargar
          </Button>
        </Box>
        <TableContainer sx={{ overflowX: 'auto' }}>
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
                  <Chip
                    size="small"
                    label={u.role}
                    sx={{ backgroundColor: u.role === 'admin' ? pastel.coral : pastel.white }}
                  />
                </TableCell>
                <TableCell>{u.department}</TableCell>
                <TableCell>{u.mfa_methods}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={u.is_candidate ? 'SI' : 'NO'}
                    sx={{ backgroundColor: u.is_candidate ? pastel.lime : pastel.white }}
                  />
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
