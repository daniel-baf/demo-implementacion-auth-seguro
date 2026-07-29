import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  TextField,
  Typography,
} from '@mui/material';
import { apiFetch, getUser } from '../api.js';
import { pastel } from '../theme.js';
import TopBar from '../components/TopBar.jsx';

const CARD_COLORS = [pastel.peach, pastel.lime, pastel.pink, pastel.blue];

export default function Notes() {
  const user = getUser();
  const [notes, setNotes] = useState([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { status, data } = await apiFetch('/notes');
    if (status === 200) setNotes(data.notes);
    else setError(data?.error || 'Error cargando notas');
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function createNote(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/notes', {
      method: 'POST',
      body: { title, content, visibility },
    });
    setBusy(false);
    if (status !== 201) {
      setError(data?.error || 'Error al crear la nota');
      return;
    }
    setTitle('');
    setContent('');
    load();
  }

  async function deleteNote(id) {
    await apiFetch(`/notes/${id}`, { method: 'DELETE' });
    load();
  }

  return (
    <>
      <TopBar />
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Alert severity="info" sx={{ mb: 3 }}>
          <strong>Regla ABAC activa:</strong> ves tus notas privadas y las notas compartidas de tu
          departamento (<strong>{user?.department}</strong>). Lo privado de otros no existe para ti.
        </Alert>

        <Card sx={{ backgroundColor: pastel.cream, mb: 4 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h5" gutterBottom>
              Nueva nota
            </Typography>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <Box component="form" onSubmit={createNote} sx={{ display: 'grid', gap: 2 }}>
              <TextField
                label="Título"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
              <TextField
                label="Contenido"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                multiline
                minRows={2}
                required
              />
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                <Chip
                  label="PRIVADA"
                  onClick={() => setVisibility('private')}
                  sx={{
                    backgroundColor: visibility === 'private' ? pastel.pink : pastel.white,
                    cursor: 'pointer',
                  }}
                />
                <Chip
                  label={`DEPARTAMENTO (${user?.department})`}
                  onClick={() => setVisibility('department')}
                  sx={{
                    backgroundColor: visibility === 'department' ? pastel.blue : pastel.white,
                    cursor: 'pointer',
                  }}
                />
                <Box sx={{ flexGrow: 1 }} />
                <Button type="submit" variant="contained" color="success" disabled={busy}>
                  Publicar
                </Button>
                <Button onClick={load} sx={{ backgroundColor: pastel.white }}>
                  Recargar
                </Button>
              </Box>
            </Box>
          </CardContent>
        </Card>

        <Box
          sx={{
            display: 'grid',
            gap: 3,
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: '1fr 1fr 1fr' },
          }}
        >
          {notes.map((note, i) => (
            <Card key={note.id} sx={{ backgroundColor: CARD_COLORS[i % CARD_COLORS.length] }}>
              <CardContent sx={{ p: 3, display: 'grid', gap: 1.5 }}>
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                  <Chip
                    size="small"
                    label={note.visibility === 'private' ? 'PRIVADA' : `DEPTO · ${note.owner_department}`}
                    sx={{ backgroundColor: note.visibility === 'private' ? pastel.pink : pastel.white }}
                  />
                  <Chip
                    size="small"
                    label={`@${note.owner_username}`}
                    sx={{ backgroundColor: pastel.white }}
                  />
                </Box>
                <Typography variant="h5">{note.title}</Typography>
                <Typography sx={{ whiteSpace: 'pre-wrap' }}>{note.content}</Typography>
                {note.owner_id === user?.id && (
                  <Box>
                    <Button size="small" color="error" onClick={() => deleteNote(note.id)}>
                      Borrar
                    </Button>
                  </Box>
                )}
              </CardContent>
            </Card>
          ))}
        </Box>

        {notes.length === 0 && (
          <Typography variant="h6" sx={{ textAlign: 'center', mt: 4 }}>
            No hay notas visibles para ti todavía.
          </Typography>
        )}
      </Container>
    </>
  );
}
