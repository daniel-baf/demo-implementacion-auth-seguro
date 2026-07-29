import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { apiFetch } from '../api.js';
import { pastel } from '../theme.js';
import TopBar from '../components/TopBar.jsx';

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '—');
const short = (s, n = 40) => (s && s.length > n ? `${s.slice(0, n)}…` : s || '—');

export default function Admin() {
  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const [u, s] = await Promise.all([apiFetch('/admin/users'), apiFetch('/admin/sessions')]);
    if (u.status === 200) setUsers(u.data.users);
    if (s.status === 200) setSessions(s.data.sessions);
    if (u.status !== 200 || s.status !== 200) setError('No se pudo cargar el panel');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function revokeSession(id) {
    setMessage('');
    setError('');
    const { status, data } = await apiFetch(`/admin/sessions/${id}/revoke`, { method: 'POST' });
    if (status === 200) setMessage('Sesión revocada: el usuario pierde acceso en su próximo request.');
    else setError(data?.error || 'No se pudo revocar');
    load();
  }

  async function revokeAll(userId, username) {
    setMessage('');
    setError('');
    const { status, data } = await apiFetch(`/admin/users/${userId}/revoke-all`, { method: 'POST' });
    if (status === 200) setMessage(`${data.revoked} sesión(es) de ${username} revocadas.`);
    else setError(data?.error || 'No se pudo revocar');
    load();
  }

  return (
    <>
      <TopBar />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography variant="h3" gutterBottom>
          Panel admin — ciclo de vida del JWT
        </Typography>

        <Alert severity="warning" sx={{ mb: 3 }}>
          <strong>RBAC:</strong> solo ves esto porque tu rol es <strong>admin</strong>. Los JWT son
          stateless y no expiran solos antes de tiempo: la revocación funciona porque cada request
          valida la sesión (<code>sid</code>) contra la base de datos.
        </Alert>

        {message && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {message}
          </Alert>
        )}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        <Card sx={{ backgroundColor: pastel.cream, mb: 4 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h5">Usuarios</Typography>
              <Button onClick={load} sx={{ backgroundColor: pastel.white }}>
                Recargar
              </Button>
            </Box>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Usuario</TableCell>
                  <TableCell>Rol</TableCell>
                  <TableCell>Departamento</TableCell>
                  <TableCell>MFA</TableCell>
                  <TableCell>Sesiones activas</TableCell>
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
                    <TableCell>{u.mfa_type || '—'}</TableCell>
                    <TableCell>{u.active_sessions}</TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        color="error"
                        disabled={u.active_sessions === 0}
                        onClick={() => revokeAll(u.id, u.username)}
                      >
                        Revocar todas
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card sx={{ backgroundColor: pastel.cream }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h5" sx={{ mb: 2 }}>
              Sesiones (refresh tokens)
            </Typography>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Usuario</TableCell>
                  <TableCell>Dispositivo</TableCell>
                  <TableCell>Creada</TableCell>
                  <TableCell>Último uso</TableCell>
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
                        <Button size="small" color="error" onClick={() => revokeSession(s.id)}>
                          Revocar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </Container>
    </>
  );
}
