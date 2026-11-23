import { Link as RouterLink } from 'react-router-dom';
import { Button } from '@mui/material';
import { ArrowBackIosNewRounded } from '@mui/icons-material';

export default function BackLink() {
  return (
    <Button
      component={RouterLink}
      to="/"
      startIcon={<ArrowBackIosNewRounded fontSize="small" />}
      color="inherit"
      sx={{ alignSelf: 'flex-start', color: 'text.secondary', px: 0.75 }}
    >
      部屋一覧
    </Button>
  );
}
