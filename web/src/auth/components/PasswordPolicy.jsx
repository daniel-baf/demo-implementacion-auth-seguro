import { Box, Typography } from '@mui/material';
import { PASSWORD_POLICY } from '../../shared/helpers/password-policy.js';

export default function PasswordPolicy({ password }) {
  return (
    <Box sx={{ display: 'grid', gap: 0.5, pl: 1 }}>
      {PASSWORD_POLICY.map((rule) => (
        <Typography
          key={rule.label}
          variant="body2"
          fontWeight={700}
          sx={{ color: rule.test(password) ? 'success.main' : 'text.disabled' }}
        >
          {rule.test(password) ? '\u2714' : '\u2716'} {rule.label}
        </Typography>
      ))}
    </Box>
  );
}
