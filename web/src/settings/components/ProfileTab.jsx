import { Box, Button, Chip, TextField, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';

export default function ProfileTab({ profile, editMode, form, onEdit, onSave, onCancel, onChange }) {
  return (
    <>
      <Typography variant="h5" gutterBottom>Datos personales (encriptados en DB)</Typography>
      <Typography variant="body2" sx={{ mb: 3, fontWeight: 500 }}>
        Tus datos estan encriptados con AES-256-GCM.
      </Typography>

      {profile && !editMode ? (
        <Box sx={{ display: 'grid', gap: 2 }}>
          <Box><Typography variant="body2" fontWeight={700}>Telefono</Typography><Typography>{profile.phone}</Typography></Box>
          <Box><Typography variant="body2" fontWeight={700}>Correo</Typography><Typography>{profile.email}</Typography></Box>
          <Box><Typography variant="body2" fontWeight={700}>DPI</Typography><Typography>{profile.dpi}</Typography></Box>
          <Box><Typography variant="body2" fontWeight={700}>Departamento</Typography><Typography>{profile.department}</Typography></Box>
          <Box>
            <Typography variant="body2" fontWeight={700}>Candidato</Typography>
            <Chip size="small" label={profile.isCandidate ? 'SI' : 'NO'}
              sx={{ width: 'fit-content', backgroundColor: profile.isCandidate ? pastel.lime : pastel.white }} />
          </Box>
          <Button variant="contained" color="success" sx={{ mt: 2, width: { xs: '100%', sm: 'fit-content' } }} onClick={onEdit}>Editar datos</Button>
        </Box>
      ) : (
        <Box component="form" onSubmit={onSave} sx={{ display: 'grid', gap: 2 }}>
          <Typography variant="body2" sx={{ fontWeight: 500 }}>Deja vacios los campos que no quieras cambiar.</Typography>
          <TextField label="Nuevo telefono" value={form.phone} onChange={(e) => onChange({ ...form, phone: e.target.value })} placeholder="502-5555-1234" />
          <TextField label="Nuevo correo" value={form.email} onChange={(e) => onChange({ ...form, email: e.target.value })} placeholder="tu@correo.gt" />
          <TextField label="Nuevo DPI" value={form.dpi} onChange={(e) => onChange({ ...form, dpi: e.target.value })} placeholder="1234567890101" inputProps={{ maxLength: 13 }} />
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
            <Button type="submit" variant="contained" color="success">Guardar</Button>
            <Button onClick={onCancel} sx={{ backgroundColor: pastel.white }}>Cancelar</Button>
          </Box>
        </Box>
      )}
    </>
  );
}
