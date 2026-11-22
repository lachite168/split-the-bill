import { Button, Modal } from '@heroui/react';
import { Field, AppDialog, Notice } from '@/components/ui';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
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
    <AppDialog
      onClose={mutation.isPending ? undefined : onClose}
      title={member ? 'メンバーを編集' : 'メンバーを追加'}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!archived && !mutation.isPending) mutation.mutate();
        }}
      >
        <Modal.Body>
          <div className="flex flex-col gap-5">
            {archived && (
              <Notice status="warning">
                部屋がアーカイブされました。編集するには解除してください。
              </Notice>
            )}
            {mutation.isError && (
              <Notice status="danger">{errorMessage(mutation.error)}</Notice>
            )}
            <Field
              label="メンバー名"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              isRequired
            />
          </div>
        </Modal.Body>
        <Modal.Footer>
          {onDelete && (
            <Button
              type="button"
              className="mr-auto"
              variant="danger-soft"
              isDisabled={archived || mutation.isPending}
              onPress={onDelete}
            >
              削除
            </Button>
          )}
          <Button
            type="button"
            variant="tertiary"
            isDisabled={mutation.isPending}
            onPress={onClose}
          >
            キャンセル
          </Button>
          <Button
            type="submit"
            variant="primary"
            isDisabled={archived || mutation.isPending}
          >
            {mutation.isPending ? '保存中…' : '保存する'}
          </Button>
        </Modal.Footer>
      </form>
    </AppDialog>
  );
}
