import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, errorMessage, type Session, type TraqUser } from '@/api';
import {
  Alert,
  Autocomplete,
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
import { RefreshRounded } from '@mui/icons-material';
import {
  roomCodeHelp as codeHelp,
  generateRoomId,
  roomCode,
  textWithin,
} from '@/lib/format';
import {
  filterTraqUsers,
  TraqUserOption,
  traqLabel,
  useTraqUsers,
} from './TraqUserPicker';

type Props = { onClose: () => void; onEnter: (session: Session) => void };

export function CreateRoom({ onClose, onEnter }: Props) {
  const [name, setName] = useState('');
  const [id, setId] = useState(generateRoomId);
  const [password, setPassword] = useState('');
  const [members, setMembers] = useState<TraqUser[]>([]);
  const users = useTraqUsers();
  const create = useMutation({
    mutationFn: () => {
      if (!textWithin(name, 32, true))
        throw new Error('部屋名は1〜32文字で入力してください');
      if (!roomCode.test(id))
        throw new Error(`部屋IDは${codeHelp}で入力してください`);
      if (!roomCode.test(password))
        throw new Error(`パスワードは${codeHelp}で入力してください`);
      if (!members.length) throw new Error('メンバーを1人以上選択してください');
      return api.create({
        id,
        name,
        password,
        members: members.map((member) => member.id),
      });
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
              <Autocomplete
                multiple
                filterSelectedOptions
                filterOptions={filterTraqUsers}
                options={users.data ?? []}
                value={members}
                onChange={(_, values) => setMembers(values)}
                getOptionDisabled={() => members.length >= 100}
                getOptionLabel={traqLabel}
                getOptionKey={(user) => user.id}
                isOptionEqualToValue={(user, value) => user.id === value.id}
                loading={users.isPending}
                loadingText="読み込み中…"
                noOptionsText="ユーザーが見つかりません"
                renderOption={({ key, ...props }, user) => (
                  <li key={key} {...props}>
                    <TraqUserOption user={user} />
                  </li>
                )}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="traQユーザー"
                    error={users.isError}
                    helperText={
                      users.error
                        ? errorMessage(users.error)
                        : 'traQの表示名またはユーザー名で検索'
                    }
                  />
                )}
              />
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
