import { Button, Modal } from '@heroui/react';
import { AppDialog, Notice } from '@/components/ui';
import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  ApiError,
  errorMessage,
  type Member,
  type MoneyRecord,
  type RecordInput,
} from '@/api';
import { operationId, recordLabels } from '@/lib/format';
import RecordFields from './RecordFields';
import { useRecordDraft, type EditorTarget } from './useRecordDraft';

type Result = {
  warnings: string[];
};
type Props = {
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
  const attempt = useRef<{
    key: string;
    input: RecordInput;
    uncertain: boolean;
  } | null>(null);
  const [uncertain, setUncertain] = useState(false);
  async function save(input: RecordInput) {
    if (target.type === 'edit') return updateRecord(target.record.id, input);
    const stored = attempt.current;
    const operation =
      stored && JSON.stringify(stored.input) === JSON.stringify(input)
        ? stored
        : {
            key: operationId(),
            input,
            uncertain: false,
          };
    attempt.current = operation;
    try {
      const result = await addRecord(input, operation.key);
      attempt.current = null;
      setUncertain(false);
      return result;
    } catch (error) {
      operation.uncertain = !(error instanceof ApiError) || error.status >= 500;
      setUncertain(operation.uncertain);
      throw error;
    }
  }
  const mutation = useMutation({
    mutationFn: () =>
      save(attempt.current?.uncertain ? attempt.current.input : readInput()),
    onSuccess: (result) => onSaved(result.warnings),
  });
  const busy = mutation.isPending;
  const disabled = busy || uncertain;
  return (
    <AppDialog
      onClose={disabled ? undefined : onClose}
      title={
        target.type === 'edit'
          ? `${recordLabels[kind]}を編集`
          : `${recordLabels[kind]}を記録`
      }
      size="md"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!busy && (!archived || uncertain)) mutation.mutate();
        }}
      >
        <Modal.Body>
          <div className="flex flex-col gap-[18px]">
            {archived && (
              <Notice status="warning">
                部屋がアーカイブされました。編集を再開するにはアーカイブを解除してください。
              </Notice>
            )}
            {mutation.isError && (
              <Notice status="danger">{errorMessage(mutation.error)}</Notice>
            )}
            {uncertain && (
              <Notice status="warning">
                保存結果を確認できませんでした。同じ入力で再送すると、二重登録せずに結果を確認できます。
              </Notice>
            )}
            <fieldset disabled={disabled} className="m-0 p-0 border-0 min-w-0">
              <RecordFields draft={draft} target={target} disabled={disabled} />
            </fieldset>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="tertiary"
            isDisabled={busy}
            onPress={onClose}
          >
            {uncertain ? '閉じて記録一覧を確認' : 'キャンセル'}
          </Button>
          <Button
            variant="primary"
            type="submit"
            isDisabled={busy || (archived && !uncertain)}
          >
            {busy ? '保存中…' : uncertain ? '同じ入力で再送' : '保存する'}
          </Button>
        </Modal.Footer>
      </form>
    </AppDialog>
  );
}
