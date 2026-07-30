import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  LinearProgress,
  Typography,
} from '@mui/material';
import { apiFetch, getUser } from '../api.js';
import { pastel } from '../theme.js';
import TopBar from '../components/TopBar.jsx';

const CANDIDATE_COLORS = [pastel.blue, pastel.lime, pastel.peach, pastel.pink, pastel.lavender];

function ResultsBar({ candidate, votes, total, color }) {
  const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography fontWeight={700}>@{candidate}</Typography>
        <Typography fontWeight={700}>
          {votes} voto{votes !== 1 ? 's' : ''} ({pct}%)
        </Typography>
      </Box>
      <LinearProgress
        variant="determinate"
        value={pct}
        sx={{
          height: 20,
          borderRadius: 10,
          border: '3px solid #0D0D0D',
          backgroundColor: pastel.white,
          '& .MuiLinearProgress-bar': { backgroundColor: color, borderRadius: 10 },
        }}
      />
    </Box>
  );
}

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
    const { status, data } = await apiFetch('/elections');
    if (status === 200) setElections(data.elections);
    else setError(data?.error || 'Error cargando elecciones');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function loadElectionDetail(id) {
    setError('');
    const { status, data } = await apiFetch(`/elections/${id}`);
    if (status !== 200) {
      setError(data?.error || 'Error');
      return;
    }
    setSelected(data.election);
    setCandidates(data.candidates);
    setResults(data.results);
    setHasVoted(data.hasVoted);
    setTotalVotes(data.totalVotes);
    setConfirmCandidate(null);
  }

  async function castVote(candidateId) {
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch(`/elections/${selected.id}/vote`, {
      method: 'POST',
      body: { candidateId },
    });
    setBusy(false);
    if (status !== 200) {
      setError(data?.error || 'Error al votar');
      return;
    }
    setHasVoted(true);
    setResults(data.results);
    setTotalVotes(data.totalVotes);
    setConfirmCandidate(null);
    load();
  }

  return (
    <>
      <TopBar />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Voto Secreto:</strong> tu voto esta encriptado y anonimizado. Nadie — ni
          siquiera el admin — puede ver por quien votaste. Solo se muestran resultados agregados.
          Departamento: <strong>{user?.department}</strong>
        </Alert>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {!selected ? (
          <>
            <Typography variant="h4" gutterBottom>
              Elecciones disponibles
            </Typography>
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
              {elections.map((e) => (
                <Card
                  key={e.id}
                  sx={{
                    backgroundColor: e.status === 'active' ? pastel.cream : pastel.white,
                    cursor: 'pointer',
                  }}
                  onClick={() => loadElectionDetail(e.id)}
                >
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                      <Chip
                        size="small"
                        label={e.status === 'active' ? 'ACTIVA' : 'CERRADA'}
                        sx={{
                          backgroundColor: e.status === 'active' ? pastel.lime : pastel.coral,
                        }}
                      />
                      <Chip size="small" label={e.department} sx={{ backgroundColor: pastel.blue }} />
                      <Chip
                        size="small"
                        label={`${e.totalVotes} votos`}
                        sx={{ backgroundColor: pastel.white }}
                      />
                    </Box>
                    <Typography variant="h5">{e.title}</Typography>
                    {e.description && (
                      <Typography variant="body2" sx={{ mt: 1 }}>
                        {e.description}
                      </Typography>
                    )}
                    {e.hasVoted && (
                      <Chip
                        label="YA VOTASTE"
                        size="small"
                        sx={{ mt: 1, backgroundColor: pastel.peach }}
                      />
                    )}
                  </CardContent>
                </Card>
              ))}
            </Box>
            {elections.length === 0 && (
              <Typography variant="h6" sx={{ textAlign: 'center', mt: 4 }}>
                No hay elecciones en tu departamento todavia.
              </Typography>
            )}
          </>
        ) : (
          <>
            <Button onClick={() => setSelected(null)} sx={{ mb: 2, backgroundColor: pastel.white }}>
              Volver a elecciones
            </Button>

            <Card sx={{ backgroundColor: pastel.cream, mb: 3 }}>
              <CardContent sx={{ p: 3 }}>
                <Box sx={{ display: 'flex', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                  <Chip
                    label={selected.status === 'active' ? 'ACTIVA' : 'CERRADA'}
                    sx={{
                      backgroundColor: selected.status === 'active' ? pastel.lime : pastel.coral,
                    }}
                  />
                  <Chip
                    size="small"
                    label={`${totalVotes} votos emitidos`}
                    sx={{ backgroundColor: pastel.white }}
                  />
                </Box>
                <Typography variant="h4">{selected.title}</Typography>
                {selected.description && (
                  <Typography variant="body1" sx={{ mt: 1 }}>
                    {selected.description}
                  </Typography>
                )}
                {hasVoted && (
                  <Alert severity="success" sx={{ mt: 2 }}>
                    Tu voto fue registrado. Nadie puede ver por quien votaste.
                  </Alert>
                )}
              </CardContent>
            </Card>

            {candidates.length > 0 && selected.status === 'active' && !hasVoted && (
              <Card sx={{ backgroundColor: pastel.lime, mb: 3 }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h5" gutterBottom>
                    Candidatos
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 2, fontWeight: 500 }}>
                    Selecciona un candidato. Esta accion es irreversible.
                  </Typography>
                  <Box
                    sx={{
                      display: 'grid',
                      gap: 2,
                      gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    }}
                  >
                    {candidates.map((c) => (
                      <Card key={c.id} sx={{ backgroundColor: pastel.white }}>
                        <CardContent sx={{ p: 2, textAlign: 'center' }}>
                          <Typography variant="h6">@{c.username}</Typography>
                          <Chip
                            size="small"
                            label={c.department}
                            sx={{ mt: 1, backgroundColor: pastel.blue }}
                          />
                          <Box sx={{ mt: 2 }}>
                            {confirmCandidate?.id === c.id ? (
                              <Box sx={{ display: 'grid', gap: 1 }}>
                                <Typography fontWeight={700} color="error">
                                  Confirmar voto?
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 1, justifyContent: 'center' }}>
                                  <Button
                                    variant="contained"
                                    color="success"
                                    size="small"
                                    disabled={busy}
                                    onClick={() => castVote(c.id)}
                                  >
                                    Si, votar
                                  </Button>
                                  <Button
                                    size="small"
                                    onClick={() => setConfirmCandidate(null)}
                                    sx={{ backgroundColor: pastel.white }}
                                  >
                                    Cancelar
                                  </Button>
                                </Box>
                              </Box>
                            ) : (
                              <Button
                                variant="contained"
                                color="success"
                                onClick={() => setConfirmCandidate(c)}
                              >
                                Votar
                              </Button>
                            )}
                          </Box>
                        </CardContent>
                      </Card>
                    ))}
                  </Box>
                </CardContent>
              </Card>
            )}

            {results && (
              <Card sx={{ backgroundColor: pastel.peach }}>
                <CardContent sx={{ p: 3 }}>
                  <Typography variant="h5" gutterBottom>
                    Resultados {selected.status === 'closed' ? '(Final)' : '(Parcial)'}
                  </Typography>
                  {results.map((r, i) => (
                    <ResultsBar
                      key={r.id}
                      candidate={r.username}
                      votes={r.votes}
                      total={totalVotes}
                      color={CANDIDATE_COLORS[i % CANDIDATE_COLORS.length]}
                    />
                  ))}
                </CardContent>
              </Card>
            )}

            {candidates.length === 0 && (
              <Alert severity="warning">
                No hay candidatos registrados en este departamento todavia.
              </Alert>
            )}
          </>
        )}
      </Container>
    </>
  );
}
