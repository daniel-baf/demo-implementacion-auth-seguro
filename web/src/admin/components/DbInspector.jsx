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
  Typography,
} from '@mui/material';
import { pastel } from '../../shared/theme.js';

export default function DbInspector({ tables, selectedTable, tableData, onReload, onInspect }) {
  return (
    <Card sx={{ backgroundColor: pastel.lavender, mt: 4 }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h5">DB Inspector</Typography>
          <Button onClick={onReload} sx={{ backgroundColor: pastel.white }}>
            Recargar
          </Button>
        </Box>
        <Typography variant="body2" sx={{ mb: 2, fontWeight: 500 }}>
          Vista raw de SQLite. Los campos encriptados (phone, email, dpi) se muestran como texto cifrado.
          Los hashes y secrets son visibles para la demo.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
          {tables.map((t) => (
            <Chip
              key={t.name}
              label={`${t.name} (${t.rowCount})`}
              onClick={() => onInspect(t.name)}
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
                      <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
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
                          <Typography sx={{ color: 'text.disabled', fontStyle: 'italic' }}>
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
  );
}
