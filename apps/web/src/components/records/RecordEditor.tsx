import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
} from '@mui/material';
import {
  errorMessage,
  type Member,
  type MoneyRecord,
  type RecordInput,
} from '@/api';
import { operationId, recordLabels } from '@/lib/format';
import {
  isRecordRejection,
  submitRecord,
  UnconfirmedRecordError,
} from '@/lib/recordOperations';
import RecordFields from './RecordFields';
import { useRecordDraft, type EditorTarget } from './useRecordDraft';

type Result = { warnings: string[] };

type Props = {
  operationScope: string;
  target: EditorTarget;
  members: Member[];
  records: MoneyRecord[];
  archived: boolean;
  addRecord: (input: RecordInput, operation: string) => Promise<Result>;
  updateRecord: (id: string, input: RecordInput) => Promise<Result>;
  onClose: () => void;
  onSaved: (warnings: string[]) => void;
};

export default function RecordEditor({
  operationScope,
  target,
  members,
  records,
  archived,
  addRecord,
  updateRecord,
  onClose,
  onSaved,
}: Props) {
  const draft = useRecordDraft(target, members, records);
  const { kind, readInput } = draft;
  const [pending, setPending] = useState(
    target.type === 'retry' ? target.operation : null,
  );
  const submitting = useRef(false);
  async function save() {
    if (target.type === 'edit')
      return updateRecord(target.record.id, readInput());
    const operation = pending ?? { key: operationId(), input: readInput() };
    try {
      return await submitRecord(operationScope, operation, addRecord);
    } catch (error) {
      if (error instanceof UnconfirmedRecordError) setPending(operation);
      else if (isRecordRejection(error)) setPending(null);
      throw error;
    }
  }

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (result) => onSaved(result.warnings),
    onSettled: () => {
      submitting.current = false;
    },
  });
  const busy = mutation.isPending;
  const uncertain = pending !== null;
  const disabled = busy || uncertain;
  return (
    <Dialog
      open
      onClose={disabled ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      aria-labelledby="record-editor-title"
    >
      <DialogTitle id="record-editor-title">
        {target.type === 'edit'
          ? `${recordLabels[kind]}を編集`
          : `${recordLabels[kind]}を記録`}
      </DialogTitle>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (submitting.current || (archived && !uncertain)) return;
          submitting.current = true;
          mutation.mutate();
        }}
      >
        <DialogContent>
          <Stack spacing={2.25}>
            {archived && (
              <Alert severity="warning">
                部屋がアーカイブされました。編集を再開するにはアーカイブを解除してください。
              </Alert>
            )}
            {mutation.isError && (
              <Alert severity="error">{errorMessage(mutation.error)}</Alert>
            )}
            {uncertain && (
              <Alert severity="warning">
                保存結果を確認できませんでした。同じ入力で再送すると、二重登録せずに結果を確認できます。
              </Alert>
            )}
            <Box
              component="fieldset"
              disabled={disabled}
              sx={{ m: 0, p: 0, border: 0, minWidth: 0 }}
            >
              <RecordFields draft={draft} target={target} disabled={disabled} />
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={onClose} disabled={busy}>
            {uncertain ? '閉じて記録一覧を確認' : 'キャンセル'}
          </Button>
          <Button
            variant="contained"
            type="submit"
            disabled={busy || (archived && !uncertain)}
          >
            {busy ? '保存中…' : uncertain ? '同じ入力で再送' : '保存する'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
