import { Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Alert, TextField, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';
import FaceScanner from './FaceScanner.jsx';

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '\u2014');

// Face used to fall through to the webauthn branch and render as "PASSKEY".
const TYPE_LABEL = { totp: 'TOTP', webauthn: 'PASSKEY', face: 'ROSTRO' };
const TYPE_COLOR = { totp: pastel.blue, webauthn: pastel.pink, face: pastel.peach };

export default function MfaTab({ methods, totpEnroll, totpCode, totpLabel, faceMode, faceBusy,
  deleteDialog, onStartTotp, onVerifyTotp, onStartWebAuthn, onStartFace, onCaptureFace,
  onCancelFace, onFaceError, onDelete, onCancelDelete, onConfirmDelete,
  onTotpCodeChange, onTotpLabelChange, onCancelTotp }) {
  return (
    <>
      <Typography variant="h5" gutterBottom>Metodos de verificacion</Typography>
      <Typography variant="body2" sx={{ mb: 3, fontWeight: 500 }}>Debes mantener al menos uno activo.</Typography>

      {methods.length === 0 && <Alert severity="warning">No tienes metodos MFA configurados.</Alert>}

      {methods.map((m) => (
        <Card key={`${m.type}-${m.id}`} sx={{ mb: 2, backgroundColor: pastel.white }}>
          <CardContent sx={{ p: 2, display: 'flex', alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: 1.5, flexWrap: 'wrap' }}>
            <Box>
              <Chip size="small" label={TYPE_LABEL[m.type] || m.type.toUpperCase()}
                sx={{ mr: 1, backgroundColor: TYPE_COLOR[m.type] || pastel.white }} />
              <Typography component="span" fontWeight={700}>{m.label}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>Agregado: {fmt(m.created_at)}</Typography>
            </Box>
            <Button size="small" color="error" onClick={() => onDelete({ type: m.type, id: m.id, label: m.label })}>Eliminar</Button>
          </CardContent>
        </Card>
      ))}

      {faceMode ? (
        <Card sx={{ mt: 3, backgroundColor: pastel.peach }}>
          <CardContent sx={{ p: 3 }}>
            <Typography fontWeight={700} gutterBottom>Escanea tu rostro</Typography>
            <Alert severity="warning" sx={{ mb: 2 }}>
              Factor de demostracion: la deteccion de vida solo comprueba que abras
              la boca frente a la camara, y el servidor aun no ata ese gesto a un
              reto especifico, asi que no sustituye a biometria real de produccion.
            </Alert>
            <FaceScanner
              busy={faceBusy}
              busyLabel="Registrando..."
              cancelLabel="Cancelar"
              onCapture={onCaptureFace}
              onError={onFaceError}
              onCancel={onCancelFace}
            />
          </CardContent>
        </Card>
      ) : !totpEnroll ? (
        <Box sx={{ display: 'flex', gap: 2, mt: 3, flexWrap: 'wrap' }}>
          <Button variant="contained" color="info" onClick={onStartTotp}>Agregar TOTP</Button>
          <Button variant="contained" color="secondary" onClick={onStartWebAuthn}>Agregar Passkey</Button>
          <Button variant="contained" color="warning" onClick={onStartFace}>Agregar rostro</Button>
        </Box>
      ) : (
        <Card sx={{ mt: 3, backgroundColor: pastel.blue }}>
          <CardContent sx={{ p: 3 }}>
            <Typography fontWeight={700} gutterBottom>Escanea este QR con tu app autenticadora</Typography>
            {totpEnroll.qrDataUrl && <Box component="img" src={totpEnroll.qrDataUrl} alt="QR TOTP"
              sx={{ width: { xs: 168, sm: 200 }, height: { xs: 168, sm: 200 }, display: 'block', mx: 'auto', my: 2, border: '1px solid #CBD5E1', borderRadius: 2, backgroundColor: '#fff' }} />}
            <Typography variant="body2" sx={{ wordBreak: 'break-all', textAlign: 'center', mb: 2 }}>
              Secreto manual: <strong>{totpEnroll.secret}</strong>
            </Typography>
            <Box component="form" onSubmit={onVerifyTotp} sx={{ display: 'grid', gap: 2 }}>
              <TextField label="Etiqueta" value={totpLabel} onChange={onTotpLabelChange} />
              <TextField label="Codigo de 6 digitos" value={totpCode} onChange={onTotpCodeChange}
                inputProps={{ maxLength: 6, inputMode: 'numeric' }} required autoFocus />
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Button type="submit" variant="contained" color="success">Verificar y guardar</Button>
                <Button onClick={onCancelTotp} sx={{ backgroundColor: pastel.white }}>Cancelar</Button>
              </Box>
            </Box>
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(deleteDialog)} onClose={onCancelDelete}>
        <DialogTitle>Eliminar metodo MFA</DialogTitle>
        <DialogContent><Typography>Eliminar <strong>{deleteDialog?.label}</strong>?</Typography></DialogContent>
        <DialogActions>
          <Button onClick={onCancelDelete} sx={{ backgroundColor: pastel.white }}>Cancelar</Button>
          <Button variant="contained" color="error" onClick={onConfirmDelete}>Eliminar</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
