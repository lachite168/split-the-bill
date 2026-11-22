import { Button, Chip, Tabs } from '@heroui/react';
import { Notice, Icon } from '@/components/ui';
import { errorMessage, type RoomView } from '@/api';
import { dateTime } from '@/lib/format';
import { Balances } from '@/components/ledger/Balances';
import { SettlementPanel } from '@/components/ledger/SettlementPanel';
import { RecordsPanel } from '@/components/records/RecordList';
import BackLink from './RoomBackLink';
import RoomStats from './RoomStats';
import RoomSettings from './RoomSettings';
import type { DialogState } from './RoomDialogs';

const screens = [
  {
    key: 'records',
    label: '記録',
    icon: <Icon name="receipt" />,
  },
  {
    key: 'settlement',
    label: '精算',
    icon: <Icon name="swap" />,
  },
  {
    key: 'settings',
    label: '設定',
    icon: <Icon name="settings" />,
  },
] as const;
export default function RoomDashboard({
  view,
  setDialog,
  refreshError,
}: {
  view: RoomView;
  setDialog: (dialog: DialogState) => void;
  refreshError: Error | null;
}) {
  const archivedAt = view.room.archived_at;
  const panels = {
    records: (
      <div className="room-columns">
        <RecordsPanel
          view={view}
          onOpen={(record) =>
            setDialog({
              type: 'record-detail',
              record,
            })
          }
          onAdd={(kind) =>
            setDialog({
              type: 'record',
              target: {
                type: 'new',
                kind,
              },
            })
          }
        />
        <Balances view={view} />
      </div>
    ),
    settlement: (
      <div className="room-columns">
        <SettlementPanel
          view={view}
          onAdd={(transfer) =>
            setDialog({
              type: 'record',
              target: {
                type: 'new',
                kind: 'settlement',
                transfer,
              },
            })
          }
        />
        <Balances view={view} />
      </div>
    ),
    settings: (
      <RoomSettings
        view={view}
        editSettings={() =>
          setDialog({
            type: 'settings',
          })
        }
        editMember={(member) =>
          setDialog({
            type: 'member',
            member,
          })
        }
        archive={() =>
          setDialog({
            type: 'archive',
          })
        }
      />
    ),
  };
  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div>
        <BackLink />
        <div className="room-heading">
          <div>
            <div className="gap-2 items-center flex-wrap flex">
              <h1 className="page-title">{view.room.name}</h1>
              {archivedAt && (
                <Chip size="sm" variant="soft">
                  <Icon name="archive" size="sm" />
                  <Chip.Label>アーカイブ済み</Chip.Label>
                </Chip>
              )}
            </div>
            <p className="mt-1.5 wrap-anywhere text-sm text-muted">
              部屋ID <span className="room-id">{view.room.id}</span>
            </p>
          </div>
          <Button
            variant="outline"
            onPress={() =>
              setDialog({
                type: 'share',
              })
            }
          >
            <Icon name="link" />
            共有リンク
          </Button>
        </div>
      </div>

      {archivedAt && (
        <Notice
          className="archive-notice"
          action={
            <Button
              variant="tertiary"
              onPress={() =>
                setDialog({
                  type: 'archive',
                })
              }
            >
              アーカイブ解除
            </Button>
          }
          status="accent"
        >
          閲覧専用です。編集するにはアーカイブを解除してください。
          <span className="block text-xs">
            アーカイブ日時 {dateTime(archivedAt)}
          </span>
        </Notice>
      )}
      {refreshError !== null && (
        <Notice status="warning">{errorMessage(refreshError)}</Notice>
      )}

      <RoomStats view={view} />
      <Tabs defaultSelectedKey="records" className="room-tabs">
        <Tabs.ListContainer>
          <Tabs.List aria-label="部屋のメニュー">
            {screens.map(({ key, label, icon }) => (
              <Tabs.Tab key={key} id={key}>
                {icon}
                {label}
                <Tabs.Indicator />
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.ListContainer>
        {screens.map(({ key }) => (
          <Tabs.Panel key={key} id={key}>
            {panels[key]}
          </Tabs.Panel>
        ))}
      </Tabs>
    </div>
  );
}
