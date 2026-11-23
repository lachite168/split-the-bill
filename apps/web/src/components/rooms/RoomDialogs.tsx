import { Button, Dialog, DialogActions, DialogTitle } from '@mui/material';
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
  | { type: 'share' | 'settings' }
  | { type: 'archive'; archived: boolean; confirmUnsettled: boolean }
  | { type: 'member'; member?: Member }
  | { type: 'delete-member'; member: Member }
  | { type: 'record'; target: EditorTarget }
  | { type: 'record-detail' | 'delete-record'; record: MoneyRecord };

export default function RoomDialogs({
  operationScope,
  view,
  access,
  dialog,
  setDialog,
  saved,
}: {
  operationScope: string;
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
            dialog.archived
              ? '部屋をアーカイブしますか？'
              : 'アーカイブを解除しますか？'
          }
          description={
            !dialog.archived
              ? 'アーカイブを解除すると、部屋の記録やメンバーを再び編集できます。'
              : dialog.confirmUnsettled
                ? '未精算の残高があります。アーカイブすると、解除するまで部屋は閲覧専用になります。'
                : 'アーカイブすると、解除するまで部屋は閲覧専用になります。'
          }
          label={dialog.archived ? 'アーカイブする' : '解除する'}
          action={() =>
            access.archive(dialog.archived, dialog.confirmUnsettled)
          }
          onClose={close}
          onDone={() =>
            saved(
              dialog.archived
                ? '部屋をアーカイブしました'
                : 'アーカイブを解除しました',
            )
          }
        />
      )}
      {dialog?.type === 'member' && (
        <MemberEditor
          member={dialog.member}
          members={view.members}
          archived={archived}
          save={access.saveMember}
          onClose={close}
          onDone={() => saved('メンバーを保存しました')}
          onDelete={
            dialog.member
              ? () =>
                  setDialog({ type: 'delete-member', member: dialog.member! })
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
          operationScope={operationScope}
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
                target: { type: 'edit', record: activeRecord },
              })
            }
            onDelete={() =>
              setDialog({ type: 'delete-record', record: activeRecord })
            }
          />
        ) : (
          <Dialog open fullWidth maxWidth="xs" onClose={close}>
            <DialogTitle>記録は削除されました</DialogTitle>
            <DialogActions>
              <Button onClick={close}>閉じる</Button>
            </DialogActions>
          </Dialog>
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
