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

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '—');

export default function ElectionsPanel({ elections, onCreateNew, onClose }) {
  return (
    <Card sx={{ backgroundColor: pastel.peach, mb: 4 }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' }, gap: 1.5, mb: 2, flexWrap: 'wrap' }}>
          <Typography variant="h5">Elecciones</Typography>
          <Button variant="contained" color="success" onClick={onCreateNew}>
            Nueva eleccion
          </Button>
        </Box>
        {elections.length === 0 ? (
          <Typography>No hay elecciones creadas.</Typography>
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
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
        )}
      </CardContent>
    </Card>
  );
}
