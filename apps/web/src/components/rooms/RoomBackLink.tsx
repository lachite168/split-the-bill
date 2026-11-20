import { Link as RouterLink } from 'react-router-dom';
import { Button } from '@mui/material';
import { ArrowBackRounded } from '@mui/icons-material';

export default function BackLink() {
  return (
    <Button
      component={RouterLink}
      to="/"
      startIcon={<ArrowBackRounded />}
      color="inherit"
      sx={{ alignSelf: 'flex-start', color: 'text.secondary' }}
    >
      ホーム
    </Button>
  );
}
