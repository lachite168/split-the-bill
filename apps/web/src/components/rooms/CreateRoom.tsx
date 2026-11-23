import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, errorMessage, type Session } from '@/api';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormHelperText,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AddRounded, CloseRounded, RefreshRounded } from '@mui/icons-material';
import {
  roomCodeHelp as codeHelp,
  generateRoomId,
  roomCode,
  textWithin,
} from '@/lib/format';

type Props = { onClose: () => void; onEnter: (session: Session) => void };

interface NameField {
  key: number;
  value: string;
}

export function CreateRoom({ onClose, onEnter }: Props) {
  const [name, setName] = useState('');
  const [id, setId] = useState(generateRoomId);
  const [password, setPassword] = useState('');
  const [members, setMembers] = useState<NameField[]>([
    { key: 1, value: '' },
    { key: 2, value: '' },
  ]);
  const [nextKey, setNextKey] = useState(3);
  const create = useMutation({
    mutationFn: () => {
      const names = members
        .map((member) => member.value)
        .filter((value) => value !== '');
      if (!textWithin(name, 32, true))
        throw new Error('部屋名は1〜32文字で入力してください');
      if (!roomCode.test(id))
        throw new Error(`部屋IDは${codeHelp}で入力してください`);
      if (!roomCode.test(password))
        throw new Error(`パスワードは${codeHelp}で入力してください`);
      if (!names.length) throw new Error('メンバーを1人以上入力してください');
      if (names.some((value) => !textWithin(value, 32, true))) {
        throw new Error('メンバー名は1〜32文字で入力してください');
      }
      if (new Set(names).size !== names.length)
        throw new Error('同じ名前のメンバーがいます');
      return api.create({ id, name, password, members: names });
    },
    onSuccess: onEnter,
  });
  return (
    <Dialog
      open
      onClose={create.isPending ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="create-title"
    >
      <DialogTitle id="create-title">部屋を作る</DialogTitle>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!create.isPending) create.mutate();
        }}
      >
        <DialogContent>
          <Stack spacing={2.5}>
            {create.isError && (
              <Alert severity="error">{errorMessage(create.error)}</Alert>
            )}
            <TextField
              label="部屋名"
              placeholder="例　京都旅行"
              value={name}
              autoFocus
              required
              onChange={(event) => setName(event.target.value)}
            />
            <TextField
              label="パスワード"
              type="password"
              value={password}
              required
              autoComplete="new-password"
              helperText={codeHelp}
              onChange={(event) => setPassword(event.target.value)}
            />
            <Box component="fieldset" className="form-section">
              <Typography component="legend" variant="subtitle1">
                メンバー
              </Typography>
              <Stack spacing={1.25}>
                {members.map((member, index) => (
                  <Stack
                    key={member.key}
                    direction="row"
                    spacing={1}
                    sx={{ alignItems: 'center' }}
                  >
                    <TextField
                      label={`メンバー ${index + 1}`}
                      value={member.value}
                      fullWidth
                      size="small"
                      onChange={(event) =>
                        setMembers((values) =>
                          values.map((value) =>
                            value.key === member.key
                              ? { ...value, value: event.target.value }
                              : value,
                          ),
                        )
                      }
                    />
                    <IconButton
                      type="button"
                      disabled={members.length === 1}
                      aria-label={`メンバー ${index + 1} の欄を削除`}
                      onClick={() =>
                        setMembers((values) =>
                          values.filter((value) => value.key !== member.key),
                        )
                      }
                    >
                      <CloseRounded fontSize="small" />
                    </IconButton>
                  </Stack>
                ))}
                <Button
                  type="button"
                  startIcon={<AddRounded />}
                  disabled={members.length >= 100}
                  sx={{ alignSelf: 'flex-start' }}
                  onClick={() => {
                    setMembers((values) => [
                      ...values,
                      { key: nextKey, value: '' },
                    ]);
                    setNextKey((key) => key + 1);
                  }}
                >
                  メンバーを追加
                </Button>
              </Stack>
            </Box>
            <details className="form-disclosure">
              <Typography component="summary" variant="body2">
                部屋IDを変更
              </Typography>
              <Stack
                direction="row"
                spacing={1}
                sx={{ alignItems: 'center', mt: 0.5 }}
              >
                <TextField
                  label="部屋ID"
                  value={id}
                  fullWidth
                  onChange={(event) => setId(event.target.value)}
                  autoComplete="off"
                  slotProps={{
                    htmlInput: {
                      autoCapitalize: 'none',
                      spellCheck: false,
                      'aria-describedby': 'create-room-id-hint',
                    },
                  }}
                />
                <IconButton
                  type="button"
                  aria-label="部屋IDを再生成"
                  onClick={() => setId(generateRoomId())}
                >
                  <RefreshRounded />
                </IconButton>
              </Stack>
              <FormHelperText id="create-room-id-hint">
                {codeHelp}
              </FormHelperText>
            </details>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={onClose} disabled={create.isPending}>
            キャンセル
          </Button>
          <Button type="submit" variant="contained" loading={create.isPending}>
            {create.isPending ? '作成中…' : '部屋を作成'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
