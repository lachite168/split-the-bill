import { useState } from 'react';
import { useSnackbar } from 'notistack';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ContentCopyRounded } from '@mui/icons-material';

export default function ShareDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const url = new URL(`/rooms/${id}`, window.location.origin).href;
  const [failed, setFailed] = useState(false);
  const { enqueueSnackbar } = useSnackbar();
  return (
    <Dialog
      open
      fullWidth
      maxWidth="sm"
      onClose={onClose}
      aria-labelledby="share-title"
    >
      <DialogTitle id="share-title">部屋を共有</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography color="text.secondary">
            リンクと部屋のパスワードを参加者に共有してください。
          </Typography>
          <TextField
            label="共有URL"
            fullWidth
            value={url}
            onFocus={(event) => event.target.select()}
            slotProps={{ input: { readOnly: true } }}
          />
          {failed && (
            <Alert severity="info">共有URLを選択してコピーしてください。</Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>閉じる</Button>
        <Button
          variant="contained"
          startIcon={<ContentCopyRounded />}
          onClick={() => {
            if (!navigator.clipboard) {
              setFailed(true);
              return;
            }
            void navigator.clipboard.writeText(url).then(
              () => {
                setFailed(false);
                enqueueSnackbar('共有リンクをコピーしました', {
                  variant: 'success',
                });
              },
              () => setFailed(true),
            );
          }}
        >
          リンクをコピー
        </Button>
      </DialogActions>
    </Dialog>
  );
}
