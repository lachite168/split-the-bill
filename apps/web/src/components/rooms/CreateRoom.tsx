import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, errorMessage, type Session, type TraqUser } from '@/api';
import {
  Alert,
  Autocomplete,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormHelperText,
  IconButton,
  Stack,
  TextField,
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
            <Stack spacing={0.25}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <TextField
                  label="部屋ID"
                  value={id}
                  required
                  fullWidth
                  onChange={(event) => setId(event.target.value)}
                  autoComplete="off"
                  slotProps={{
                    htmlInput: { autoCapitalize: 'none', spellCheck: false },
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
              <FormHelperText>{codeHelp}。自由に変更できます。</FormHelperText>
            </Stack>
            <TextField
              label="パスワード"
              type="password"
              value={password}
              required
              autoComplete="new-password"
              helperText={codeHelp}
              onChange={(event) => setPassword(event.target.value)}
            />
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
                  label="メンバー"
                  error={users.isError}
                  helperText={
                    users.error
                      ? errorMessage(users.error)
                      : 'traQの表示名またはユーザー名で検索'
                  }
                />
              )}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={onClose} disabled={create.isPending}>
            キャンセル
          </Button>
          <Button type="submit" variant="contained" disabled={create.isPending}>
            {create.isPending ? '作成中…' : '部屋を作成'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
