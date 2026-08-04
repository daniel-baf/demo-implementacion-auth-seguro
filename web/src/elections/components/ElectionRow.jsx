import { Box, Button, Chip, Paper, SvgIcon, Typography } from '@mui/material';

function OpenIcon(props) {
  return (
    <SvgIcon {...props} viewBox="0 0 24 24">
      <path d="M9.2 16.2 4.8 11.8l1.4-1.4 3 3L17.8 4.8l1.4 1.4-10 10Z" />
    </SvgIcon>
  );
}

function UpcomingIcon(props) {
  return (
    <SvgIcon {...props} viewBox="0 0 24 24">
      <path d="M12 4a8 8 0 1 0 8 8 8 8 0 0 0-8-8Zm1 4v4.6l3 1.8-.8 1.4L11 13V8Z" />
    </SvgIcon>
  );
}

export default function ElectionRow({ title, status, detailText, ctaLabel, onCtaClick }) {
  const isOpen = status === 'open';
  const StatusIcon = isOpen ? OpenIcon : UpcomingIcon;

  return (
    <Paper
      elevation={0}
      sx={{
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 2,
        p: 1.5,
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'stretch', sm: 'center' },
        gap: 1.5,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: { xs: 'space-between', sm: 'flex-start' },
          gap: 1.5,
          width: { xs: '100%', sm: 'auto' },
        }}
      >
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            display: 'grid',
            placeItems: 'center',
            bgcolor: isOpen ? 'success.light' : 'warning.light',
            color: isOpen ? 'success.main' : 'warning.main',
            flexShrink: 0,
          }}
        >
          <StatusIcon fontSize="small" />
        </Box>

        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography variant="h6" sx={{ color: 'text.primary', mb: 0.25 }}>
            {title}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {detailText}
          </Typography>
        </Box>

        <Chip
          size="small"
          label={isOpen ? 'Abierta' : 'Proximamente'}
          sx={{
            bgcolor: isOpen ? 'success.light' : 'warning.light',
            color: isOpen ? 'success.dark' : 'warning.dark',
            borderColor: 'transparent',
            flexShrink: 0,
          }}
        />
      </Box>

      <Box sx={{ width: { xs: '100%', sm: 'auto' }, ml: { sm: 'auto' } }}>
        <Button
          variant={isOpen ? 'contained' : 'outlined'}
          color={isOpen ? 'primary' : 'secondary'}
          onClick={onCtaClick}
          sx={{ width: { xs: '100%', sm: 'auto' } }}
        >
          {ctaLabel}
        </Button>
      </Box>
    </Paper>
  );
}
