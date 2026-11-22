import { Button, Modal } from '@heroui/react';
import { AppDialog, Notice } from '@/components/ui';
import { useMutation } from '@tanstack/react-query';
import { errorMessage } from '@/api';

export function ActionDialog({
  title,
  description,
  label,
  danger,
  action,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  label: string;
  danger?: boolean;
  action: () => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const mutation = useMutation({
    mutationFn: action,
    onSuccess: onDone,
  });
  return (
    <AppDialog onClose={mutation.isPending ? undefined : onClose} title={title}>
      <Modal.Body>
        <div className="flex flex-col gap-3">
          {mutation.isError && (
            <Notice status="danger">{errorMessage(mutation.error)}</Notice>
          )}
          <p className="text-muted">{description}</p>
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button
          autoFocus
          variant="tertiary"
          isDisabled={mutation.isPending}
          onPress={onClose}
        >
          キャンセル
        </Button>
        <Button
          variant={danger ? 'danger' : 'primary'}
          isDisabled={mutation.isPending}
          onPress={() => mutation.mutate()}
        >
          {mutation.isPending ? '処理中…' : label}
        </Button>
      </Modal.Footer>
    </AppDialog>
  );
}
