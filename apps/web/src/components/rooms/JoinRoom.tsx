import { Button, Modal } from '@heroui/react';
import { Field, AppDialog, Notice } from '@/components/ui';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, errorMessage, type Session } from '@/api';
import type { FormEvent } from 'react';
import { roomCodeHelp as codeHelp, roomCode } from '@/lib/format';

type Props = {
  onClose: () => void;
  onEnter: (session: Session) => void;
};
export function JoinRoom({
  id,
  onClose,
  onEnter,
}: Props & {
  id?: string;
}) {
  const [roomId, setRoomId] = useState(id ?? '');
  const [password, setPassword] = useState('');
  const join = useMutation({
    mutationFn: () => {
      if (!roomCode.test(roomId))
        throw new Error(`部屋IDは${codeHelp}で入力してください`);
      if (!roomCode.test(password))
        throw new Error(`パスワードは${codeHelp}で入力してください`);
      return api.join(roomId, password);
    },
    onSuccess: onEnter,
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!join.isPending) join.mutate();
  }
  return (
    <AppDialog
      onClose={join.isPending ? undefined : onClose}
      title="部屋に入室"
    >
      <form onSubmit={submit}>
        <Modal.Body>
          <div className="flex flex-col gap-5">
            {id && (
              <p className="text-muted">
                共有されたパスワードを入力してください。
              </p>
            )}
            {join.isError && (
              <Notice status="danger">{errorMessage(join.error)}</Notice>
            )}
            <Field
              label="部屋ID"
              value={roomId}
              autoFocus={!id}
              onChange={(event) => setRoomId(event.target.value)}
              autoComplete="off"
              readOnly={Boolean(id)}
              autoCapitalize="none"
              spellCheck={false}
              isRequired
            />
            <Field
              label="パスワード"
              type="password"
              autoFocus={Boolean(id)}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              isRequired
            />
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="tertiary"
            isDisabled={join.isPending}
            onPress={onClose}
          >
            キャンセル
          </Button>
          <Button type="submit" variant="primary" isDisabled={join.isPending}>
            {join.isPending ? '確認中…' : '入室する'}
          </Button>
        </Modal.Footer>
      </form>
    </AppDialog>
  );
}
