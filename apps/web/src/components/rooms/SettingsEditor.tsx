import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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
import { errorMessage } from '@/api';
import { roomCode, textWithin } from '@/lib/format';

export function SettingsEditor({
  name,
  archived,
  save,
  onClose,
  onDone,
}: {
  name: string;
  archived: boolean;
  save: (name: string, password?: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [roomName, setRoomName] = useState(name);
  const [password, setPassword] = useState('');
  const mutation = useMutation({
    mutationFn: () => {
      if (!textWithin(roomName, 32, true))
        throw new Error('部屋名は1〜32文字で入力してください');
      if (password && !roomCode.test(password)) {
        throw new Error(
          'パスワードは半角英数字・ハイフン・アンダースコアの4〜32文字で入力してください',
        );
      }
      return save(roomName, password || undefined);
    },
    onSuccess: onDone,
  });
  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={mutation.isPending ? undefined : onClose}
      aria-labelledby="settings-title"
    >
      <DialogTitle id="settings-title">部屋情報を編集</DialogTitle>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!archived && !mutation.isPending) mutation.mutate();
        }}
      >
        <DialogContent>
          <Stack spacing={2.5}>
            {archived && (
              <Alert severity="warning">
                部屋がアーカイブされました。編集するには解除してください。
              </Alert>
            )}
            {mutation.isError && (
              <Alert severity="error">{errorMessage(mutation.error)}</Alert>
            )}
            <TextField
              label="部屋名"
              autoFocus
              required
              value={roomName}
              onChange={(event) => setRoomName(event.target.value)}
            />
            <TextField
              label="新しいパスワード（任意）"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              helperText="空欄の場合は現在のパスワードを使います。"
            />
            {password && (
              <Typography variant="body2" color="text.secondary">
                入室済みのブラウザは引き続き部屋を開けます。
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={onClose} disabled={mutation.isPending}>
            キャンセル
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={archived || mutation.isPending}
          >
            {mutation.isPending ? '保存中…' : '保存する'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
