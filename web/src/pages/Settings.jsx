import { useCallback, useEffect, useState } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { apiFetch } from '../api.js';
import { pastel } from '../theme.js';
import TopBar from '../components/TopBar.jsx';

const fmt = (ts) => (ts ? new Date(ts * 1000).toLocaleString() : '\u2014');

function TabPanel({ children, value, index }) {
  return value === index ? <Box sx={{ py: 3 }}>{children}</Box> : null;
}

export default function Settings() {
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [profile, setProfile] = useState(null);
  const [editProfile, setEditProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({ phone: '', email: '', dpi: '' });

  const [methods, setMethods] = useState([]);
  const [totpEnroll, setTotpEnroll] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpLabel, setTotpLabel] = useState('');
  const [deleteDialog, setDeleteDialog] = useState(null);
  const [busy, setBusy] = useState(false);

  const showSuccess = (msg) => {
    setSuccess(msg);
    setError('');
    setTimeout(() => setSuccess(''), 4000);
  };
  const showError = (msg) => {
    setError(msg);
    setSuccess('');
  };

  const loadProfile = useCallback(async () => {
    const { status, data } = await apiFetch('/settings/profile');
    if (status === 200) setProfile(data.profile);
  }, []);

  const loadMethods = useCallback(async () => {
    const { status, data } = await apiFetch('/settings/mfa');
    if (status === 200) setMethods(data.methods);
  }, []);

  useEffect(() => {
    loadProfile();
    loadMethods();
  }, [loadProfile, loadMethods]);

  async function saveProfile(e) {
    e.preventDefault();
    setBusy(true);
    const { status, data } = await apiFetch('/settings/profile', {
      method: 'PUT',
      body: profileForm,
    });
    setBusy(false);
    if (status === 200) {
      showSuccess('Perfil actualizado');
      setEditProfile(false);
      setProfileForm({ phone: '', email: '', dpi: '' });
      loadProfile();
    } else {
      showError(data?.error || 'Error al actualizar');
    }
  }

  async function startTotpEnroll() {
    setError('');
    setBusy(true);
    const { status, data } = await apiFetch('/settings/mfa/totp/enroll', { method: 'POST' });
    setBusy(false);
    if (status === 200) {
      setTotpEnroll(data);
      setTotpCode('');
      setTotpLabel('');
    } else {
      showError(data?.error || 'No se pudo generar TOTP');
    }
  }

  async function verifyTotp(e) {
    e.preventDefault();
    setBusy(true);
    const { status, data } = await apiFetch('/settings/mfa/totp/verify', {
      method: 'POST',
      body: { code: totpCode, secret: totpEnroll.secret, label: totpLabel || 'Authenticator App' },
    });
    setBusy(false);
    if (status === 200) {
      showSuccess('TOTP agregado correctamente');
      setTotpEnroll(null);
      loadMethods();
    } else {
      showError(data?.error || 'Codigo invalido');
    }
  }

  async function startWebAuthnEnroll() {
    setError('');
    setBusy(true);
    try {
      const optRes = await apiFetch('/settings/mfa/webauthn/register-options', { method: 'POST' });
      if (optRes.status !== 200) throw new Error(optRes.data?.error || 'Error');
      const attestation = await startRegistration({ optionsJSON: optRes.data });
      const verifyRes = await apiFetch('/settings/mfa/webauthn/register-verify', {
        method: 'POST',
        body: { response: attestation, label: 'Passkey' },
      });
      if (verifyRes.status !== 200) throw new Error(verifyRes.data?.error || 'Verificacion fallida');
      showSuccess('Passkey agregada correctamente');
      loadMethods();
    } catch (err) {
      showError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteMethod() {
    if (!deleteDialog) return;
    setBusy(true);
    const { type, id } = deleteDialog;
    const { status, data } = await apiFetch(`/settings/mfa/${type}/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (status === 200) {
      showSuccess('Metodo eliminado');
      setDeleteDialog(null);
      loadMethods();
    } else {
      showError(data?.error || 'Error al eliminar');
    }
  }

  return (
    <>
      <TopBar />
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Typography variant="h3" gutterBottom>
          Ajustes
        </Typography>

        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {success}
          </Alert>
        )}

        <Card sx={{ backgroundColor: pastel.cream }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ borderBottom: '3px solid #0D0D0D' }}>
            <Tab label="Metodos MFA" />
            <Tab label="Perfil" />
          </Tabs>

          <CardContent sx={{ p: 3 }}>
            <TabPanel value={tab} index={0}>
              <Typography variant="h5" gutterBottom>
                Metodos de verificacion configurados
              </Typography>
              <Typography variant="body2" sx={{ mb: 3, fontWeight: 500 }}>
                Al iniciar sesion podras elegir cual usar. Debes mantener al menos uno activo.
              </Typography>

              {methods.length === 0 && (
                <Alert severity="warning">No tienes metodos MFA configurados.</Alert>
              )}

              {methods.map((m) => (
                <Card key={`${m.type}-${m.id}`} sx={{ mb: 2, backgroundColor: pastel.white }}>
                  <CardContent
                    sx={{
                      p: 2,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <Box>
                      <Chip
                        size="small"
                        label={m.type === 'totp' ? 'TOTP' : 'PASSKEY'}
                        sx={{
                          mr: 1,
                          backgroundColor: m.type === 'totp' ? pastel.blue : pastel.pink,
                        }}
                      />
                      <Typography component="span" fontWeight={700}>
                        {m.label}
                      </Typography>
                      <Typography variant="body2" sx={{ color: '#666' }}>
                        Agregado: {fmt(m.created_at)}
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      color="error"
                      onClick={() => setDeleteDialog({ type: m.type, id: m.id, label: m.label })}
                    >
                      Eliminar
                    </Button>
                  </CardContent>
                </Card>
              ))}

              {!totpEnroll ? (
                <Box sx={{ display: 'flex', gap: 2, mt: 3, flexWrap: 'wrap' }}>
                  <Button
                    variant="contained"
                    color="info"
                    disabled={busy}
                    onClick={startTotpEnroll}
                  >
                    Agregar TOTP
                  </Button>
                  <Button
                    variant="contained"
                    color="secondary"
                    disabled={busy}
                    onClick={startWebAuthnEnroll}
                  >
                    Agregar Passkey
                  </Button>
                </Box>
              ) : (
                <Card sx={{ mt: 3, backgroundColor: pastel.blue }}>
                  <CardContent sx={{ p: 3 }}>
                    <Typography fontWeight={700} gutterBottom>
                      Escanea este QR con tu app autenticadora
                    </Typography>
                    {totpEnroll.qrDataUrl && (
                      <Box
                        component="img"
                        src={totpEnroll.qrDataUrl}
                        alt="QR TOTP"
                        sx={{
                          width: 200,
                          height: 200,
                          display: 'block',
                          mx: 'auto',
                          my: 2,
                          border: '3px solid #0D0D0D',
                          borderRadius: 2,
                          backgroundColor: '#fff',
                        }}
                      />
                    )}
                    <Typography variant="body2" sx={{ wordBreak: 'break-all', textAlign: 'center', mb: 2 }}>
                      Secreto manual: <strong>{totpEnroll.secret}</strong>
                    </Typography>
                    <Box component="form" onSubmit={verifyTotp} sx={{ display: 'grid', gap: 2 }}>
                      <TextField
                        label="Etiqueta (ej: Mi telefono)"
                        value={totpLabel}
                        onChange={(e) => setTotpLabel(e.target.value)}
                      />
                      <TextField
                        label="Codigo de 6 digitos"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        inputProps={{ maxLength: 6, inputMode: 'numeric' }}
                        required
                        autoFocus
                      />
                      <Box sx={{ display: 'flex', gap: 1 }}>
                        <Button type="submit" variant="contained" color="success" disabled={busy}>
                          Verificar y guardar
                        </Button>
                        <Button
                          onClick={() => setTotpEnroll(null)}
                          sx={{ backgroundColor: pastel.white }}
                        >
                          Cancelar
                        </Button>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              )}
            </TabPanel>

            <TabPanel value={tab} index={1}>
              <Typography variant="h5" gutterBottom>
                Datos personales (encriptados en DB)
              </Typography>
              <Typography variant="body2" sx={{ mb: 3, fontWeight: 500 }}>
                Tus datos estan encriptados con AES-256-GCM. Solo se muestran enmascarados.
              </Typography>

              {profile && !editProfile ? (
                <Box sx={{ display: 'grid', gap: 2 }}>
                  <Box sx={{ display: 'grid', gap: 1 }}>
                    <Typography variant="body2" fontWeight={700}>
                      Telefono
                    </Typography>
                    <Typography>{profile.phone}</Typography>
                  </Box>
                  <Box sx={{ display: 'grid', gap: 1 }}>
                    <Typography variant="body2" fontWeight={700}>
                      Correo
                    </Typography>
                    <Typography>{profile.email}</Typography>
                  </Box>
                  <Box sx={{ display: 'grid', gap: 1 }}>
                    <Typography variant="body2" fontWeight={700}>
                      DPI
                    </Typography>
                    <Typography>{profile.dpi}</Typography>
                  </Box>
                  <Box sx={{ display: 'grid', gap: 1 }}>
                    <Typography variant="body2" fontWeight={700}>
                      Departamento
                    </Typography>
                    <Typography>{profile.department}</Typography>
                  </Box>
                  <Box sx={{ display: 'grid', gap: 1 }}>
                    <Typography variant="body2" fontWeight={700}>
                      Candidato
                    </Typography>
                    <Chip
                      size="small"
                      label={profile.isCandidate ? 'SI' : 'NO'}
                      sx={{
                        width: 'fit-content',
                        backgroundColor: profile.isCandidate ? pastel.lime : pastel.white,
                      }}
                    />
                  </Box>
                  <Button
                    variant="contained"
                    color="success"
                    sx={{ mt: 2, width: 'fit-content' }}
                    onClick={() => {
                      setEditProfile(true);
                      setProfileForm({ phone: '', email: '', dpi: '' });
                    }}
                  >
                    Editar datos
                  </Button>
                </Box>
              ) : (
                <Box component="form" onSubmit={saveProfile} sx={{ display: 'grid', gap: 2 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    Deja vacios los campos que no quieras cambiar.
                  </Typography>
                  <TextField
                    label="Nuevo telefono"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    placeholder="502-5555-1234"
                  />
                  <TextField
                    label="Nuevo correo"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    placeholder="tu@correo.gt"
                  />
                  <TextField
                    label="Nuevo DPI"
                    value={profileForm.dpi}
                    onChange={(e) => setProfileForm({ ...profileForm, dpi: e.target.value })}
                    placeholder="1234567890101"
                    inputProps={{ maxLength: 13 }}
                  />
                  <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button type="submit" variant="contained" color="success" disabled={busy}>
                      Guardar
                    </Button>
                    <Button
                      onClick={() => setEditProfile(false)}
                      sx={{ backgroundColor: pastel.white }}
                    >
                      Cancelar
                    </Button>
                  </Box>
                </Box>
              )}
            </TabPanel>
          </CardContent>
        </Card>

        <Dialog open={Boolean(deleteDialog)} onClose={() => setDeleteDialog(null)}>
          <DialogTitle>Eliminar metodo MFA</DialogTitle>
          <DialogContent>
            <Typography>
              Estas seguro de eliminar <strong>{deleteDialog?.label}</strong>?
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setDeleteDialog(null)} sx={{ backgroundColor: pastel.white }}>
              Cancelar
            </Button>
            <Button variant="contained" color="error" disabled={busy} onClick={deleteMethod}>
              Eliminar
            </Button>
          </DialogActions>
        </Dialog>
      </Container>
    </>
  );
}
