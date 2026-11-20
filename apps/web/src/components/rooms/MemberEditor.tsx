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
} from '@mui/material';
import { errorMessage, type Member } from '@/api';
import { textWithin } from '@/lib/format';

export function MemberEditor({
  member,
  archived,
  save,
  onClose,
  onDone,
  onDelete,
}: {
  member?: Member;
  archived: boolean;
  save: (name: string, id?: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(member?.name ?? '');
  const mutation = useMutation({
    mutationFn: () => {
      if (!textWithin(name, 32, true))
        throw new Error('メンバー名は1〜32文字で入力してください');
      return save(name, member?.id);
    },
    onSuccess: onDone,
  });
  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={mutation.isPending ? undefined : onClose}
      aria-labelledby="member-title"
    >
      <DialogTitle id="member-title">
        {member ? 'メンバーを編集' : 'メンバーを追加'}
      </DialogTitle>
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
              label="メンバー名"
              autoFocus
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          {onDelete && (
            <Button
              type="button"
              color="error"
              sx={{ mr: 'auto' }}
              onClick={onDelete}
              disabled={archived || mutation.isPending}
            >
              削除
            </Button>
          )}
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
