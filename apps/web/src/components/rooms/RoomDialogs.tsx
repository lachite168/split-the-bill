import { Button, Modal } from '@heroui/react';
import { AppDialog } from '@/components/ui';
import type { Member, MoneyRecord, RoomView, roomApi } from '@/api';
import { ActionDialog } from '@/components/ActionDialog';
import { RecordDetail } from '@/components/records/RecordDetail';
import RecordEditor from '@/components/records/RecordEditor';
import type { EditorTarget } from '@/components/records/useRecordDraft';
import { recordTitle } from '@/components/records/RecordList';
import { MemberEditor } from './MemberEditor';
import { SettingsEditor } from './SettingsEditor';
import ShareDialog from './ShareDialog';

export type DialogState =
  | {
      type: 'share' | 'settings' | 'archive';
    }
  | {
      type: 'member';
      member?: Member;
    }
  | {
      type: 'delete-member';
      member: Member;
    }
  | {
      type: 'record';
      target: EditorTarget;
    }
  | {
      type: 'record-detail' | 'delete-record';
      record: MoneyRecord;
    };
export default function RoomDialogs({
  view,
  access,
  dialog,
  setDialog,
  saved,
}: {
  view: RoomView;
  access: ReturnType<typeof roomApi>;
  dialog: DialogState | null;
  setDialog: (dialog: DialogState | null) => void;
  saved: (message: string, warnings?: string[]) => void;
}) {
  const close = () => setDialog(null);
  const archived = Boolean(view.room.archived_at);
  const activeRecord =
    dialog?.type === 'record-detail'
      ? view.records.find((record) => record.id === dialog.record.id)
      : undefined;
  const archiveDescription = archived
    ? 'アーカイブを解除すると、部屋の記録やメンバーを再び編集できます。'
    : view.ledger.status === 'pending'
      ? '未精算の残高があります。アーカイブすると、解除するまで部屋は閲覧専用になります。'
      : 'アーカイブすると、解除するまで部屋は閲覧専用になります。';
  return (
    <>
      {dialog?.type === 'share' && (
        <ShareDialog id={view.room.id} onClose={close} />
      )}
      {dialog?.type === 'settings' && (
        <SettingsEditor
          name={view.room.name}
          archived={archived}
          save={access.settings}
          onClose={close}
          onDone={() => saved('部屋情報を保存しました')}
        />
      )}
      {dialog?.type === 'archive' && (
        <ActionDialog
          title={
            archived
              ? 'アーカイブを解除しますか？'
              : '部屋をアーカイブしますか？'
          }
          description={archiveDescription}
          label={archived ? '解除する' : 'アーカイブする'}
          action={() =>
            access.archive(!archived, view.ledger.status === 'pending')
          }
          onClose={close}
          onDone={() =>
            saved(
              archived
                ? 'アーカイブを解除しました'
                : '部屋をアーカイブしました',
            )
          }
        />
      )}
      {dialog?.type === 'member' && (
        <MemberEditor
          member={dialog.member}
          archived={archived}
          save={access.saveMember}
          onClose={close}
          onDone={() => saved('メンバーを保存しました')}
          onDelete={
            dialog.member
              ? () =>
                  setDialog({
                    type: 'delete-member',
                    member: dialog.member!,
                  })
              : undefined
          }
        />
      )}
      {dialog?.type === 'delete-member' && (
        <ActionDialog
          title="メンバーを削除しますか？"
          description={`「${dialog.member.name}」を部屋から削除します。`}
          label="削除する"
          danger
          action={() => access.deleteMember(dialog.member.id)}
          onClose={close}
          onDone={() => saved('メンバーを削除しました')}
        />
      )}
      {dialog?.type === 'record' && (
        <RecordEditor
          target={dialog.target}
          members={view.members}
          records={view.records}
          archived={archived}
          addRecord={access.addRecord}
          updateRecord={access.updateRecord}
          onClose={close}
          onSaved={(warnings) => saved('金銭記録を保存しました', warnings)}
        />
      )}
      {dialog?.type === 'record-detail' &&
        (activeRecord ? (
          <RecordDetail
            record={activeRecord}
            view={view}
            onClose={close}
            onEdit={() =>
              setDialog({
                type: 'record',
                target: {
                  type: 'edit',
                  record: activeRecord,
                },
              })
            }
            onDelete={() =>
              setDialog({
                type: 'delete-record',
                record: activeRecord,
              })
            }
          />
        ) : (
          <AppDialog onClose={close} title="記録は削除されました" size="sm">
            <Modal.Footer>
              <Button variant="tertiary" onPress={close}>
                閉じる
              </Button>
            </Modal.Footer>
          </AppDialog>
        ))}
      {dialog?.type === 'delete-record' && (
        <ActionDialog
          title="金銭記録を削除しますか？"
          description={
            view.records.some(
              (record) =>
                record.input.kind === 'refund' &&
                record.input.expense_id === dialog.record.id,
            )
              ? `「${recordTitle(dialog.record)}」を削除し、関連する返金は単独の記録として残します。`
              : `「${recordTitle(dialog.record)}」を削除して残高を再計算します。`
          }
          label="削除する"
          danger
          action={() => access.deleteRecord(dialog.record.id)}
          onClose={close}
          onDone={() => saved('金銭記録を削除しました')}
        />
      )}
    </>
  );
}
