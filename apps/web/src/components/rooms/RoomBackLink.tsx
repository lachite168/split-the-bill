import { Link as RouterLink } from 'react-router-dom';
import { Button } from '@mui/material';
import { ArrowBackRounded } from '@mui/icons-material';

export default function BackLink() {
  return (
    <Button
      component={RouterLink}
      to="/"
      startIcon={<ArrowBackRounded />}
      sx={{ alignSelf: 'flex-start' }}
    >
      開いた部屋
    </Button>
  );
}
