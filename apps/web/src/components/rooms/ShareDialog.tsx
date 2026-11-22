import { Button, Modal, toast } from '@heroui/react';
import { Field, AppDialog, Notice, Icon } from '@/components/ui';
import { useState } from 'react';

export default function ShareDialog({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const url = new URL(`/rooms/${id}`, window.location.origin).href;
  const [failed, setFailed] = useState(false);
  return (
    <AppDialog onClose={onClose} title="部屋を共有" size="md">
      <Modal.Body>
        <div className="flex flex-col gap-4">
          <p className="text-muted">
            リンクと部屋のパスワードを参加者に共有してください。
          </p>
          <Field
            label="共有URL"
            value={url}
            onFocus={(event) => event.target.select()}
            readOnly
          />
          {failed && (
            <Notice status="accent">
              共有URLを選択してコピーしてください。
            </Notice>
          )}
        </div>
      </Modal.Body>
      <Modal.Footer>
        <Button variant="tertiary" onPress={onClose}>
          閉じる
        </Button>
        <Button
          variant="primary"
          onPress={() => {
            if (!navigator.clipboard) {
              setFailed(true);
              return;
            }
            void navigator.clipboard.writeText(url).then(
              () => {
                setFailed(false);
                toast.success('共有リンクをコピーしました', { timeout: 3500 });
              },
              () => setFailed(true),
            );
          }}
        >
          <Icon name="copy" />
          リンクをコピー
        </Button>
      </Modal.Footer>
    </AppDialog>
  );
}
