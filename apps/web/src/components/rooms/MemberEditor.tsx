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
} from '@mui/material';
import { errorMessage, type Member, type TraqUser } from '@/api';
import { TraqUserPicker } from './TraqUserPicker';

export function MemberEditor({
  member,
  members,
  archived,
  save,
  onClose,
  onDone,
  onDelete,
}: {
  member?: Member;
  members: Member[];
  archived: boolean;
  save: (traqId: string, id?: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
  onDelete?: () => void;
}) {
  const [selected, setSelected] = useState<TraqUser | null>(() =>
    member?.traq_id && member.traq_name
      ? { id: member.traq_id, name: member.traq_name, displayName: member.name }
      : null,
  );
  const excluded = new Set(
    members.flatMap((other) =>
      other.id !== member?.id && other.traq_id ? [other.traq_id] : [],
    ),
  );
  const mutation = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error('traQユーザーを選択してください');
      return save(selected.id, member?.id);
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
            <TraqUserPicker
              selected={selected}
              onChange={setSelected}
              excluded={excluded}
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
            disabled={archived || mutation.isPending || !selected}
          >
            {mutation.isPending ? '保存中…' : '保存する'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
