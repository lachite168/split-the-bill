import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, errorMessage, type Session } from '@/api';
import type { FormEvent } from 'react';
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
import { roomCodeHelp as codeHelp, roomCode } from '@/lib/format';

type Props = { onClose: () => void; onEnter: (session: Session) => void };

export function JoinRoom({ id, onClose, onEnter }: Props & { id?: string }) {
  const [roomId, setRoomId] = useState(id ?? '');
  const [password, setPassword] = useState('');
  const join = useMutation({
    mutationFn: () => {
      if (!roomCode.test(roomId))
        throw new Error(`部屋IDは${codeHelp}で入力してください`);
      if (!roomCode.test(password))
        throw new Error(`パスワードは${codeHelp}で入力してください`);
      return api.join(roomId, password);
    },
    onSuccess: onEnter,
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!join.isPending) join.mutate();
  }
  return (
    <Dialog
      open
      onClose={join.isPending ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="join-title"
    >
      <DialogTitle id="join-title">部屋に入室</DialogTitle>
      <form onSubmit={submit}>
        <DialogContent>
          <Stack spacing={2.5}>
            {id && (
              <Typography color="text.secondary">
                共有されたパスワードを入力してください。
              </Typography>
            )}
            {join.isError && (
              <Alert severity="error">{errorMessage(join.error)}</Alert>
            )}
            <TextField
              label="部屋ID"
              value={roomId}
              autoFocus={!id}
              required
              onChange={(event) => setRoomId(event.target.value)}
              slotProps={{
                input: { readOnly: Boolean(id) },
                htmlInput: { autoCapitalize: 'none', spellCheck: false },
              }}
              autoComplete="off"
            />
            <TextField
              label="パスワード"
              type="password"
              required
              autoFocus={Boolean(id)}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={onClose} disabled={join.isPending}>
            キャンセル
          </Button>
          <Button type="submit" variant="contained" disabled={join.isPending}>
            {join.isPending ? '確認中…' : '入室する'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
