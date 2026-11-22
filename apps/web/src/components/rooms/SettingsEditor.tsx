import { Button, Modal } from '@heroui/react';
import { Field, AppDialog, Notice } from '@/components/ui';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { errorMessage } from '@/api';
import { roomCode, textWithin } from '@/lib/format';

export function SettingsEditor({
  name,
  archived,
  save,
  onClose,
  onDone,
}: {
  name: string;
  archived: boolean;
  save: (name: string, password?: string) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const [roomName, setRoomName] = useState(name);
  const [password, setPassword] = useState('');
  const mutation = useMutation({
    mutationFn: () => {
      if (!textWithin(roomName, 32, true))
        throw new Error('部屋名は1〜32文字で入力してください');
      if (password && !roomCode.test(password)) {
        throw new Error(
          'パスワードは半角英数字・ハイフン・アンダースコアの4〜32文字で入力してください',
        );
      }
      return save(roomName, password || undefined);
    },
    onSuccess: onDone,
  });
  return (
    <AppDialog
      onClose={mutation.isPending ? undefined : onClose}
      title="部屋情報を編集"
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
              label="部屋名"
              autoFocus
              value={roomName}
              onChange={(event) => setRoomName(event.target.value)}
              isRequired
            />
            <Field
              label="新しいパスワード（任意）"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              description="空欄の場合は現在のパスワードを使います。"
            />
            {password && (
              <p className="text-sm text-muted">
                入室済みのブラウザは引き続き部屋を開けます。
              </p>
            )}
          </div>
        </Modal.Body>
        <Modal.Footer>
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
