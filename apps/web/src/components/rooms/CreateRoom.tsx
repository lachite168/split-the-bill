import { Button, Modal } from '@heroui/react';
import { Field, AppDialog, Notice, Icon } from '@/components/ui';
import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, errorMessage, type Session } from '@/api';
import {
  roomCodeHelp as codeHelp,
  generateRoomId,
  roomCode,
  textWithin,
} from '@/lib/format';

type Props = {
  onClose: () => void;
  onEnter: (session: Session) => void;
};
interface NameField {
  key: number;
  value: string;
}
export function CreateRoom({ onClose, onEnter }: Props) {
  const [name, setName] = useState('');
  const [id, setId] = useState(generateRoomId);
  const [password, setPassword] = useState('');
  const [members, setMembers] = useState<NameField[]>([
    {
      key: 1,
      value: '',
    },
    {
      key: 2,
      value: '',
    },
  ]);
  const [nextKey, setNextKey] = useState(3);
  const create = useMutation({
    mutationFn: () => {
      const names = members
        .map((member) => member.value)
        .filter((value) => value !== '');
      if (!textWithin(name, 32, true))
        throw new Error('部屋名は1〜32文字で入力してください');
      if (!roomCode.test(id))
        throw new Error(`部屋IDは${codeHelp}で入力してください`);
      if (!roomCode.test(password))
        throw new Error(`パスワードは${codeHelp}で入力してください`);
      if (!names.length) throw new Error('メンバーを1人以上入力してください');
      if (names.some((value) => !textWithin(value, 32, true))) {
        throw new Error('メンバー名は1〜32文字で入力してください');
      }
      if (new Set(names).size !== names.length)
        throw new Error('同じ名前のメンバーがいます');
      return api.create({
        id,
        name,
        password,
        members: names,
      });
    },
    onSuccess: onEnter,
  });
  return (
    <AppDialog
      onClose={create.isPending ? undefined : onClose}
      title="部屋を作る"
      size="md"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!create.isPending) create.mutate();
        }}
      >
        <Modal.Body>
          <div className="flex flex-col gap-5">
            {create.isError && (
              <Notice status="danger">{errorMessage(create.error)}</Notice>
            )}
            <Field
              label="部屋名"
              placeholder="例　京都旅行"
              value={name}
              autoFocus
              onChange={(event) => setName(event.target.value)}
              isRequired
            />
            <div className="flex items-start gap-2">
              <Field
                label="部屋ID"
                value={id}
                onChange={(event) => setId(event.target.value)}
                description={codeHelp + '。自由に変更できます。'}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                isRequired
              />
              <Button
                type="button"
                className="mt-6"
                aria-label="部屋IDを再生成"
                variant="tertiary"
                isIconOnly
                onPress={() => setId(generateRoomId())}
              >
                <Icon name="refresh" />
              </Button>
            </div>
            <Field
              label="パスワード"
              type="password"
              value={password}
              autoComplete="new-password"
              onChange={(event) => setPassword(event.target.value)}
              description={codeHelp}
              isRequired
            />
            <div className="flex flex-col gap-[10px]">
              <h3 className="text-sm font-semibold">メンバー</h3>
              {members.map((member, index) => (
                <div key={member.key} className="flex items-end gap-2">
                  <Field
                    label={`メンバー ${index + 1}`}
                    value={member.value}
                    onChange={(event) =>
                      setMembers((values) =>
                        values.map((value) =>
                          value.key === member.key
                            ? {
                                ...value,
                                value: event.target.value,
                              }
                            : value,
                        ),
                      )
                    }
                  />
                  <Button
                    type="button"
                    aria-label={`メンバー ${index + 1} の欄を削除`}
                    variant="tertiary"
                    isIconOnly
                    isDisabled={members.length === 1}
                    onPress={() =>
                      setMembers((values) =>
                        values.filter((value) => value.key !== member.key),
                      )
                    }
                  >
                    <Icon name="close" size="sm" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                className="self-start"
                variant="tertiary"
                isDisabled={members.length >= 100}
                onPress={() => {
                  setMembers((values) => [
                    ...values,
                    {
                      key: nextKey,
                      value: '',
                    },
                  ]);
                  setNextKey((key) => key + 1);
                }}
              >
                <Icon name="plus" />
                メンバーの入力欄を追加
              </Button>
            </div>
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button
            type="button"
            variant="tertiary"
            isDisabled={create.isPending}
            onPress={onClose}
          >
            キャンセル
          </Button>
          <Button type="submit" variant="primary" isDisabled={create.isPending}>
            {create.isPending ? '作成中…' : '部屋を作成'}
          </Button>
        </Modal.Footer>
      </form>
    </AppDialog>
  );
}
