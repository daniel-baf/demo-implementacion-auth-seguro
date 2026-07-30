import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { apiFetch } from '../api.js';
import { pastel } from '../theme.js';
import TopBar from '../components/TopBar.jsx';

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '\u2014');
const short = (s, n = 40) => (s && s.length > n ? `${s.slice(0, n)}\u2026` : s || '\u2014');

export default function Admin() {
  const [users, setUsers] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [elections, setElections] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [electionDialog, setElectionDialog] = useState(false);
  const [electionForm, setElectionForm] = useState({
    department: 'ventas',
    title: '',
    description: '',
  });
  const [dbTables, setDbTables] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [tableData, setTableData] = useState(null);

  const showMsg = (msg) => {
    setMessage(msg);
    setError('');
  };
  const showErr = (msg) => {
    setError(msg);
    setMessage('');
  };

  const load = useCallback(async () => {
    const [u, s, e] = await Promise.all([
      apiFetch('/admin/users'),
      apiFetch('/admin/sessions'),
      apiFetch('/admin/elections'),
    ]);
    if (u.status === 200) setUsers(u.data.users);
    if (s.status === 200) setSessions(s.data.sessions);
    if (e.status === 200) setElections(e.data.elections);
    if (u.status !== 200 || s.status !== 200) setError('No se pudo cargar el panel');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadDbTables = useCallback(async () => {
    const { status, data } = await apiFetch('/admin/db/tables');
    if (status === 200) setDbTables(data.tables);
  }, []);

  useEffect(() => {
    loadDbTables();
  }, [loadDbTables]);

  async function inspectTable(name) {
    setSelectedTable(name);
    const { status, data } = await apiFetch(`/admin/db/tables/${name}`);
    if (status === 200) setTableData(data);
  }

  async function revokeSession(id) {
    const { status, data } = await apiFetch(`/admin/sessions/${id}/revoke`, { method: 'POST' });
    if (status === 200) showMsg('Sesion revocada.');
    else showErr(data?.error || 'No se pudo revocar');
    load();
  }

  async function revokeAll(userId, username) {
    const { status, data } = await apiFetch(`/admin/users/${userId}/revoke-all`, { method: 'POST' });
    if (status === 200) showMsg(`${data.revoked} sesion(es) de ${username} revocadas.`);
    else showErr(data?.error || 'No se pudo revocar');
    load();
  }

  async function toggleCandidate(userId, username) {
    const { status, data } = await apiFetch(`/admin/users/${userId}/toggle-candidate`, {
      method: 'POST',
    });
    if (status === 200) {
      showMsg(`${username} ahora ${data.isCandidate ? 'ES' : 'NO ES'} candidato.`);
    } else {
      showErr(data?.error || 'Error');
    }
    load();
  }

  async function createElection(e) {
    e.preventDefault();
    const { status, data } = await apiFetch('/admin/elections', {
      method: 'POST',
      body: electionForm,
    });
    if (status === 201) {
      showMsg(`Eleccion "${data.election.title}" creada.`);
      setElectionDialog(false);
      setElectionForm({ department: 'ventas', title: '', description: '' });
      load();
    } else {
      showErr(data?.error || 'Error al crear eleccion');
    }
  }

  async function closeElection(id, title) {
    const { status, data } = await apiFetch(`/admin/elections/${id}/close`, { method: 'POST' });
    if (status === 200) showMsg(`Eleccion "${title}" cerrada.`);
    else showErr(data?.error || 'Error');
    load();
  }

  return (
    <>
      <TopBar />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Typography variant="h3" gutterBottom>
          Panel admin
        </Typography>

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
              <Typography variant="h5">Usuarios y candidatos</Typography>
              <Button onClick={load} sx={{ backgroundColor: pastel.white }}>
                Recargar
              </Button>
            </Box>
            <Table>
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
                        onClick={() => toggleCandidate(u.id, u.username)}
                      >
                        {u.is_candidate ? 'Quitar candidato' : 'Hacer candidato'}
                      </Button>
                    </TableCell>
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

        <Card sx={{ backgroundColor: pastel.peach, mb: 4 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h5">Elecciones</Typography>
              <Button
                variant="contained"
                color="success"
                onClick={() => setElectionDialog(true)}
              >
                Nueva eleccion
              </Button>
            </Box>
            {elections.length === 0 ? (
              <Typography>No hay elecciones creadas.</Typography>
            ) : (
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Titulo</TableCell>
                    <TableCell>Depto</TableCell>
                    <TableCell>Estado</TableCell>
                    <TableCell>Votos</TableCell>
                    <TableCell>Creada</TableCell>
                    <TableCell></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {elections.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell sx={{ fontWeight: 700 }}>{e.title}</TableCell>
                      <TableCell>{e.department}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={e.status === 'active' ? 'ACTIVA' : 'CERRADA'}
                          sx={{
                            backgroundColor: e.status === 'active' ? pastel.lime : pastel.coral,
                          }}
                        />
                      </TableCell>
                      <TableCell>{e.total_votes}</TableCell>
                      <TableCell>{fmt(e.created_at)}</TableCell>
                      <TableCell>
                        {e.status === 'active' && (
                          <Button
                            size="small"
                            color="error"
                            onClick={() => closeElection(e.id, e.title)}
                          >
                            Cerrar
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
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

        <Card sx={{ backgroundColor: pastel.lavender, mt: 4 }}>
          <CardContent sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="h5">DB Inspector</Typography>
              <Button onClick={loadDbTables} sx={{ backgroundColor: pastel.white }}>
                Recargar
              </Button>
            </Box>
            <Typography variant="body2" sx={{ mb: 2, fontWeight: 500 }}>
              Vista raw de SQLite. Los campos encriptados (phone, email, dpi) se muestran como texto cifrado.
              Los hashes y secrets son visibles para la demo.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
              {dbTables.map((t) => (
                <Chip
                  key={t.name}
                  label={`${t.name} (${t.rowCount})`}
                  onClick={() => inspectTable(t.name)}
                  sx={{
                    cursor: 'pointer',
                    backgroundColor: selectedTable === t.name ? pastel.pink : pastel.white,
                  }}
                />
              ))}
            </Box>
            {tableData && (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      {tableData.columns.map((c) => (
                        <TableCell key={c.name} sx={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                          {c.name}
                          <Typography variant="caption" sx={{ display: 'block', color: '#666' }}>
                            {c.type}
                          </Typography>
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {tableData.rows.map((row, i) => (
                      <TableRow key={i}>
                        {tableData.columns.map((c) => (
                          <TableCell
                            key={c.name}
                            sx={{
                              maxWidth: 260,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              fontFamily: 'monospace',
                              fontSize: '0.75rem',
                            }}
                            title={String(row[c.name] ?? '')}
                          >
                            {row[c.name] === null ? (
                              <Typography sx={{ color: '#999', fontStyle: 'italic' }}>
                                NULL
                              </Typography>
                            ) : (
                              String(row[c.name])
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {tableData.rows.length === 0 && (
                  <Typography sx={{ textAlign: 'center', mt: 2, fontStyle: 'italic' }}>
                    Tabla vacia
                  </Typography>
                )}
              </Box>
            )}
          </CardContent>
        </Card>

        <Dialog open={electionDialog} onClose={() => setElectionDialog(false)}>
          <DialogTitle>Nueva eleccion</DialogTitle>
          <DialogContent>
            <Box component="form" onSubmit={createElection} sx={{ display: 'grid', gap: 2, mt: 1 }}>
              <TextField
                select
                label="Departamento"
                value={electionForm.department}
                onChange={(e) =>
                  setElectionForm({ ...electionForm, department: e.target.value })
                }
              >
                <MenuItem value="ventas">ventas</MenuItem>
                <MenuItem value="ingenieria">ingenieria</MenuItem>
                <MenuItem value="marketing">marketing</MenuItem>
                <MenuItem value="it">it</MenuItem>
              </TextField>
              <TextField
                label="Titulo"
                value={electionForm.title}
                onChange={(e) => setElectionForm({ ...electionForm, title: e.target.value })}
                required
              />
              <TextField
                label="Descripcion"
                value={electionForm.description}
                onChange={(e) => setElectionForm({ ...electionForm, description: e.target.value })}
                multiline
                minRows={2}
              />
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setElectionDialog(false)} sx={{ backgroundColor: pastel.white }}>
              Cancelar
            </Button>
            <Button
              variant="contained"
              color="success"
              disabled={!electionForm.title.trim()}
              onClick={createElection}
            >
              Crear
            </Button>
          </DialogActions>
        </Dialog>
      </Container>
    </>
  );
}
