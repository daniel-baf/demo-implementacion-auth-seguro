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

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '—');

function StatusChip({ status }) {
  const active = status === 'active';
  return (
    <Chip
      size="small"
      label={active ? 'ACTIVA' : 'CERRADA'}
      sx={{ backgroundColor: active ? pastel.lime : pastel.coral }}
    />
  );
}

export default function ElectionsPanel({ elections, onCreateNew, onClose }) {
  return (
    <Card sx={{ backgroundColor: pastel.peach, mb: 4 }}>
      <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5">Elecciones</Typography>
          <Button variant="contained" color="success" onClick={onCreateNew}>
            Nueva eleccion
          </Button>
        </Box>
        {elections.length === 0 ? (
          <Typography>No hay elecciones creadas.</Typography>
        ) : (
          <>
            {/* Cards below sm, the six-column table from sm up. See RecordCard. */}
            <Stack spacing={1.25} sx={{ display: { xs: 'flex', sm: 'none' } }}>
              {elections.map((e) => (
                <RecordCard
                  key={e.id}
                  title={e.title}
                  badge={<StatusChip status={e.status} />}
                  fields={[
                    { label: 'Departamento', value: e.department },
                    { label: 'Votos', value: e.total_votes },
                    { label: 'Creada', value: fmt(e.created_at) },
                  ]}
                  actions={
                    e.status === 'active' && (
                      <Button size="small" color="error" onClick={() => onClose(e.id, e.title)}>
                        Cerrar
                      </Button>
                    )
                  }
                />
              ))}
            </Stack>

            <TableContainer sx={{ overflowX: 'auto', display: { xs: 'none', sm: 'block' } }}>
              <Table sx={{ minWidth: 760 }}>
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
                        <StatusChip status={e.status} />
                      </TableCell>
                      <TableCell>{e.total_votes}</TableCell>
                      <TableCell>{fmt(e.created_at)}</TableCell>
                      <TableCell>
                        {e.status === 'active' && (
                          <Button size="small" color="error" onClick={() => onClose(e.id, e.title)}>
                            Cerrar
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </CardContent>
    </Card>
  );
}
