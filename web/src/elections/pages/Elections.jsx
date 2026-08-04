import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Divider,
  Paper,
  Stack,
  SvgIcon,
  Typography,
} from '@mui/material';
import { castVote as castVoteApi, getElection, listElections } from '../services/elections-api.js';
import { getUser } from '../../shared/api/session.js';
import AppShell from '../../shared/components/AppShell.jsx';
import ElectionRow from '../components/ElectionRow.jsx';

function LockIcon(props) {
  return (
    <SvgIcon {...props} viewBox="0 0 24 24">
      <path d="M17 9h-1V7a4 4 0 1 0-8 0v2H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2Zm-7-2a2 2 0 1 1 4 0v2h-4V7Zm3 8.7V17h-2v-1.3a2 2 0 1 1 2 0Z" />
    </SvgIcon>
  );
}

function initialsFromUser(user) {
  const value = user?.username || 'US';
  return value
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function fmtDate(ts) {
  if (!ts) return 'Fecha no disponible';
  return new Date(ts * 1000).toLocaleDateString();
}

export default function Elections() {
  const user = getUser();
  const [elections, setElections] = useState([]);
  const [selected, setSelected] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [hasVoted, setHasVoted] = useState(false);
  const [totalVotes, setTotalVotes] = useState(0);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { status, data } = await listElections();
    if (status === 200) {
      setElections(data.elections);
      return;
    }
    setError(data?.error || 'No se pudieron cargar las elecciones');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const metrics = useMemo(() => {
    const active = elections.filter((e) => e.status === 'active').length;
    const upcoming = elections.filter((e) => e.status !== 'active').length;
    const voted = elections.filter((e) => e.hasVoted).length;
    const participation = elections.length ? Math.round((voted / elections.length) * 100) : 0;
    return { active, upcoming, participation };
  }, [elections]);

  async function loadElectionDetail(electionId) {
    setError('');
    setInfo('');
    const { status, data } = await getElection(electionId);
    if (status !== 200) {
      setError(data?.error || 'No se pudo cargar el detalle de la eleccion');
      return;
    }
    setSelected(data.election);
    setCandidates(data.candidates);
    setHasVoted(data.hasVoted);
    setTotalVotes(data.totalVotes);
  }

  async function castVote(candidateId) {
    if (!selected) return;
    setBusy(true);
    setError('');
    const { status, data } = await castVoteApi(selected.id, candidateId);
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'No se pudo registrar el voto');
      return;
    }
    setHasVoted(true);
    setTotalVotes(data.totalVotes);
    setInfo('Tu voto fue registrado y ya no puede modificarse.');
    load();
  }

  function handleRowAction(election) {
    if (election.status === 'active') {
      loadElectionDetail(election.id);
      return;
    }
    setInfo('Guardaremos un recordatorio visual para revisar esta eleccion mas adelante.');
  }

  return (
    <AppShell>
      <Stack spacing={2.5}>
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 2,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="overline">Elecciones</Typography>
            <Typography variant="h3" sx={{ fontSize: { xs: '1.125rem', sm: '1.375rem' }, mt: 0.25 }}>
              Elecciones disponibles
            </Typography>
            <Box sx={{ mt: 1, display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary' }}>
              <LockIcon sx={{ fontSize: 16 }} />
              <Typography variant="body2">
                Voto encriptado y anonimo · Departamento {user?.department?.toUpperCase() || 'N/A'}
              </Typography>
            </Box>
          </Box>

          <Avatar sx={{ width: 36, height: 36, bgcolor: 'primary.light', color: 'primary.main' }}>
            {initialsFromUser(user)}
          </Avatar>
        </Box>

        {error && <Alert severity="error">{error}</Alert>}
        {info && <Alert severity="info">{info}</Alert>}

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
            gap: 1.5,
            width: '100%',
          }}
        >
          <Paper
            elevation={0}
            sx={{
              width: '100%',
              bgcolor: 'surfaceMuted.main',
              borderRadius: 2,
              p: { xs: 2.5, sm: 2.5 },
              minHeight: { xs: 116, sm: 116 },
            }}
          >
            <Typography variant="overline" sx={{ fontSize: '0.75rem' }}>
              Activas
            </Typography>
            <Typography sx={{ fontSize: { xs: '1.7rem', sm: '1.75rem' }, fontWeight: 500, lineHeight: 1.2, mt: 0.25 }}>
              {metrics.active}
            </Typography>
          </Paper>

          <Paper
            elevation={0}
            sx={{
              width: '100%',
              bgcolor: 'surfaceMuted.main',
              borderRadius: 2,
              p: { xs: 2.5, sm: 2.5 },
              minHeight: { xs: 116, sm: 116 },
            }}
          >
            <Typography variant="overline" sx={{ fontSize: '0.75rem' }}>
              Proximas
            </Typography>
            <Typography sx={{ fontSize: { xs: '1.7rem', sm: '1.75rem' }, fontWeight: 500, lineHeight: 1.2, mt: 0.25 }}>
              {metrics.upcoming}
            </Typography>
          </Paper>

          <Paper
            elevation={0}
            sx={{
              width: '100%',
              bgcolor: 'surfaceMuted.main',
              borderRadius: 2,
              p: { xs: 2.5, sm: 2.5 },
              minHeight: { xs: 116, sm: 116 },
            }}
          >
            <Typography variant="overline" sx={{ fontSize: '0.75rem' }}>
              Participacion
            </Typography>
            <Typography sx={{ fontSize: { xs: '1.7rem', sm: '1.75rem' }, fontWeight: 500, lineHeight: 1.2, mt: 0.25 }}>
              {metrics.participation}%
            </Typography>
          </Paper>
        </Box>

        <Stack spacing={1.25}>
          {elections.map((election) => (
            <ElectionRow
              key={election.id}
              title={election.title}
              status={election.status === 'active' ? 'open' : 'upcoming'}
              detailText={`Creada: ${fmtDate(election.created_at)} · Participacion: ${election.totalVotes} votos`}
              ctaLabel={election.status === 'active' ? 'Votar' : 'Recordarme'}
              onCtaClick={() => handleRowAction(election)}
            />
          ))}

          {elections.length === 0 && (
            <Paper elevation={0} sx={{ borderRadius: 2, p: 2.5, textAlign: 'center' }}>
              <Typography variant="body1">No hay elecciones disponibles por ahora.</Typography>
            </Paper>
          )}
        </Stack>

        {selected && (
          <Paper elevation={0} sx={{ borderRadius: 2, p: 2.5 }}>
            <Stack spacing={2}>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
                <Typography variant="h5">{selected.title}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Votos emitidos: {totalVotes}
                </Typography>
              </Box>

              {selected.description && <Typography variant="body1">{selected.description}</Typography>}

              <Divider />

              {hasVoted ? (
                <Alert severity="success">Tu voto ya fue registrado en esta eleccion.</Alert>
              ) : (
                <Stack spacing={1}>
                  {candidates.map((candidate) => (
                    <Paper
                      key={candidate.id}
                      elevation={0}
                      sx={{
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 2,
                        p: 1.25,
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        alignItems: { xs: 'stretch', sm: 'center' },
                        gap: 1,
                      }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="h6">@{candidate.username}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Departamento {candidate.department}
                        </Typography>
                      </Box>
                      <Button
                        variant="contained"
                        color="primary"
                        onClick={() => castVote(candidate.id)}
                        disabled={busy}
                        sx={{ width: { xs: '100%', sm: 'auto' } }}
                      >
                        Confirmar voto
                      </Button>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Stack>
          </Paper>
        )}
      </Stack>
    </AppShell>
  );
}
