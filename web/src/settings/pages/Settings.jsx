import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Card, CardContent, Container, Tab, Tabs, Typography } from '@mui/material';
import { pastel } from '../../shared/theme.js';
import AppShell from '../../shared/components/AppShell.jsx';
import MfaPanel from '../../auth/components/MfaPanel.jsx';
import ProfileTab from '../components/ProfileTab.jsx';
import { getProfile, updateProfile } from '../services/settings-api.js';

function TabPanel({ children, value, index }) {
  return value === index ? <Box sx={{ py: 3 }}>{children}</Box> : null;
}

const EMPTY_FORM = { phone: '', email: '', dpi: '' };

export default function Settings() {
  const [tab, setTab] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [profile, setProfile] = useState(null);
  const [editProfile, setEditProfile] = useState(false);
  const [profileForm, setProfileForm] = useState(EMPTY_FORM);

  const showSuccess = useCallback((msg) => {
    setSuccess(msg);
    setError('');
    setTimeout(() => setSuccess(''), 4000);
  }, []);
  const showError = useCallback((msg) => {
    setError(msg);
    setSuccess('');
  }, []);

  const loadProfile = useCallback(async () => {
    const { status, data } = await getProfile();
    if (status === 200) setProfile(data.profile);
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function saveProfile(e) {
    e.preventDefault();
    const { status, data } = await updateProfile(profileForm);
    if (status !== 200) return showError(data?.error || 'Error');
    showSuccess('Perfil actualizado');
    setEditProfile(false);
    setProfileForm(EMPTY_FORM);
    loadProfile();
  }

  return (
    <AppShell>
      {/* See the note in Admin.jsx — AppShell owns the horizontal padding. */}
      <Container maxWidth="md" disableGutters sx={{ py: { xs: 1, sm: 2 } }}>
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
          <Tabs
            value={tab}
            onChange={(_, v) => setTab(v)}
            variant="scrollable"
            allowScrollButtonsMobile
            sx={{ borderBottom: '1px solid', borderColor: 'divider' }}
          >
            <Tab label="Metodos MFA" />
            <Tab label="Perfil" />
          </Tabs>
          <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
            <TabPanel value={tab} index={0}>
              <MfaPanel onSuccess={showSuccess} onError={showError} />
            </TabPanel>
            <TabPanel value={tab} index={1}>
              <ProfileTab
                profile={profile}
                editMode={editProfile}
                form={profileForm}
                onEdit={() => {
                  setEditProfile(true);
                  setProfileForm(EMPTY_FORM);
                }}
                onSave={saveProfile}
                onCancel={() => setEditProfile(false)}
                onChange={setProfileForm}
              />
            </TabPanel>
          </CardContent>
        </Card>
      </Container>
    </AppShell>
  );
}
