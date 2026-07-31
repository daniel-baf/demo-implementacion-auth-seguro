import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Container, Typography } from '@mui/material';
import { listElections, getElection, castVote as castVoteApi } from '../services/elections-api.js';
import { getUser } from '../../shared/api/session.js';
import { pastel } from '../../shared/theme.js';
import TopBar from '../../shared/components/TopBar.jsx';
import ElectionCard from '../components/ElectionCard.jsx';
import CandidateCard from '../components/CandidateCard.jsx';
import ResultsBar from '../components/ResultsBar.jsx';

const CANDIDATE_COLORS = [pastel.blue, pastel.lime, pastel.peach, pastel.pink, pastel.lavender];

export default function Elections() {
  const user = getUser();
  const [elections, setElections] = useState([]);
  const [selected, setSelected] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [results, setResults] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [totalVotes, setTotalVotes] = useState(0);
  const [error, setError] = useState('');
  const [confirmCandidate, setConfirmCandidate] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { status, data } = await listElections();
    if (status === 200) setElections(data.elections);
    else setError(data?.error || 'Error');
  }, []);

  useEffect(() => { load(); }, [load]);

  async function loadElectionDetail(id) {
    setError('');
    const { status, data } = await getElection(id);
    if (status !== 200) { setError(data?.error || 'Error'); return; }
    setSelected(data.election); setCandidates(data.candidates); setResults(data.results);
    setHasVoted(data.hasVoted); setTotalVotes(data.totalVotes); setConfirmCandidate(null);
  }

  async function castVote(candidateId) {
    setError(''); setBusy(true);
    const { status, data } = await castVoteApi(selected.id, candidateId);
    setBusy(false);
    if (status !== 200) { setError(data?.error || 'Error al votar'); return; }
    setHasVoted(true); setResults(data.results); setTotalVotes(data.totalVotes);
    setConfirmCandidate(null); load();
  }

  return (
    <>
      <TopBar />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Voto Secreto:</strong> tu voto esta encriptado y anonimizado.
          Departamento: <strong>{user?.department}</strong>
        </Alert>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {!selected ? (
          <>
            <Typography variant="h4" gutterBottom>Elecciones disponibles</Typography>
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              {elections.map((e) => <ElectionCard key={e.id} election={e} onClick={() => loadElectionDetail(e.id)} />)}
            </Box>
            {elections.length === 0 && <Typography variant="h6" sx={{ textAlign: 'center', mt: 4 }}>No hay elecciones.</Typography>}
          </>
        ) : (
          <>
            <Button onClick={() => setSelected(null)} sx={{ mb: 2, backgroundColor: pastel.white }}>Volver</Button>

            <Card sx={{ backgroundColor: pastel.cream, mb: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                  <Chip label={selected.status === 'active' ? 'ACTIVA' : 'CERRADA'}
                    sx={{ backgroundColor: selected.status === 'active' ? pastel.lime : pastel.coral }} />
                  <Chip size="small" label={`${totalVotes} votos`} sx={{ backgroundColor: pastel.white }} />
                </Box>
                <Typography variant="h4">{selected.title}</Typography>
                {selected.description && <Typography variant="body1" sx={{ mt: 1 }}>{selected.description}</Typography>}
                {hasVoted && <Alert severity="success" sx={{ mt: 2 }}>Tu voto fue registrado.</Alert>}
              </CardContent>
            </Card>

            {candidates.length > 0 && selected.status === 'active' && !hasVoted && (
              <Card sx={{ backgroundColor: pastel.lime, mb: 3 }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h5" gutterBottom>Candidatos</Typography>
                  <Typography variant="body2" sx={{ mb: 2, fontWeight: 500 }}>Selecciona un candidato.</Typography>
                  <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                    {candidates.map((c) => (
                      <CandidateCard key={c.id} candidate={c} isConfirming={confirmCandidate?.id === c.id}
                        busy={busy} onSelect={() => setConfirmCandidate(c)}
                        onConfirm={() => castVote(c.id)} onCancel={() => setConfirmCandidate(null)} />
                    ))}
                  </Box>
                </CardContent>
              </Card>
            )}

            {results && (
              <Card sx={{ backgroundColor: pastel.peach }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h5" gutterBottom>Resultados {selected.status === 'closed' ? '(Final)' : '(Parcial)'}</Typography>
                  {results.map((r, i) => (
                    <ResultsBar key={r.id} candidate={r.username} votes={r.votes} total={totalVotes}
                      color={CANDIDATE_COLORS[i % CANDIDATE_COLORS.length]} />
                  ))}
                </CardContent>
              </Card>
            )}

            {candidates.length === 0 && <Alert severity="warning">No hay candidatos registrados.</Alert>}
          </>
        )}
      </Container>
    </>
  );
}
