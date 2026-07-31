import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
} from '@mui/material';
import { pastel } from '../../shared/theme.js';

export default function CreateElectionDialog({ open, form, onClose, onChange, onSubmit }) {
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>Nueva eleccion</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'grid', gap: 2, mt: 1 }}>
          <TextField
            select
            label="Departamento"
            value={form.department}
            onChange={(e) => onChange({ ...form, department: e.target.value })}
          >
            <MenuItem value="ventas">ventas</MenuItem>
            <MenuItem value="ingenieria">ingenieria</MenuItem>
            <MenuItem value="marketing">marketing</MenuItem>
            <MenuItem value="it">it</MenuItem>
          </TextField>
          <TextField
            label="Titulo"
            value={form.title}
            onChange={(e) => onChange({ ...form, title: e.target.value })}
            required
          />
          <TextField
            label="Descripcion"
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
            multiline
            minRows={2}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ backgroundColor: pastel.white }}>
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="success"
          disabled={!form.title.trim()}
          onClick={onSubmit}
        >
          Crear
        </Button>
      </DialogActions>
    </Dialog>
  );
}
