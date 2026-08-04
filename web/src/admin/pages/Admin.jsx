import { useCallback, useEffect, useState } from 'react';
import { Alert, Container, Typography } from '@mui/material';
import * as adminApi from '../services/admin-api.js';
import AppShell from '../../shared/components/AppShell.jsx';
import UsersTable from '../components/UsersTable.jsx';
import SessionsTable from '../components/SessionsTable.jsx';
import ElectionsPanel from '../components/ElectionsPanel.jsx';
import DbInspector from '../components/DbInspector.jsx';
import CreateElectionDialog from '../components/CreateElectionDialog.jsx';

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
      adminApi.listUsers(),
      adminApi.listSessions(),
      adminApi.listElections(),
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
    const { status, data } = await adminApi.listTables();
    if (status === 200) setDbTables(data.tables);
  }, []);

  useEffect(() => {
    loadDbTables();
  }, [loadDbTables]);

  async function inspectTable(name) {
    setSelectedTable(name);
    const { status, data } = await adminApi.readTable(name);
    if (status === 200) setTableData(data);
  }

  async function revokeSession(id) {
    const { status, data } = await adminApi.revokeSession(id);
    if (status === 200) showMsg('Sesion revocada.');
    else showErr(data?.error || 'No se pudo revocar');
    load();
  }

  async function revokeAll(userId, username) {
    const { status, data } = await adminApi.revokeAllUserSessions(userId);
    if (status === 200) showMsg(`${data.revoked} sesion(es) de ${username} revocadas.`);
    else showErr(data?.error || 'No se pudo revocar');
    load();
  }

  async function toggleCandidate(userId, username) {
    const { status, data } = await adminApi.toggleCandidate(userId);
    if (status === 200) {
      showMsg(`${username} ahora ${data.isCandidate ? 'ES' : 'NO ES'} candidato.`);
    } else {
      showErr(data?.error || 'Error');
    }
    load();
  }

  async function createElection() {
    const { status, data } = await adminApi.createElection(electionForm);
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
    const { status, data } = await adminApi.closeElection(id);
    if (status === 200) showMsg(`Eleccion "${title}" cerrada.`);
    else showErr(data?.error || 'Error');
    load();
  }

  return (
    <AppShell>
      {/* disableGutters because AppShell already pads the main region; the
          Container's own 16px would stack on top of it and cost a phone a
          further 32px of the 360px it has. */}
      <Container maxWidth="lg" disableGutters sx={{ py: 1 }}>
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

        <UsersTable
          users={users}
          onReload={load}
          onToggleCandidate={toggleCandidate}
          onRevokeAll={revokeAll}
        />

        <ElectionsPanel
          elections={elections}
          onCreateNew={() => setElectionDialog(true)}
          onClose={closeElection}
        />

        <SessionsTable sessions={sessions} onRevoke={revokeSession} />

        <DbInspector
          tables={dbTables}
          selectedTable={selectedTable}
          tableData={tableData}
          onReload={loadDbTables}
          onInspect={inspectTable}
        />

        <CreateElectionDialog
          open={electionDialog}
          form={electionForm}
          onClose={() => setElectionDialog(false)}
          onChange={setElectionForm}
          onSubmit={createElection}
        />
      </Container>
    </AppShell>
  );
}
