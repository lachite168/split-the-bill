import {
  Box,
  Button,
  Card,
  Divider,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  AddRounded,
  ArchiveOutlined,
  EditOutlined,
  UnarchiveOutlined,
} from '@mui/icons-material';
import type { Member, RoomView } from '@/api';
import TraqAvatar from '@/components/TraqAvatar';
import { dateTime } from '@/lib/format';

export default function RoomSettings({
  view,
  editSettings,
  editMember,
  archive,
}: {
  view: RoomView;
  editSettings: () => void;
  editMember: (member?: Member) => void;
  archive: () => void;
}) {
  const archived = Boolean(view.room.archived_at);
  return (
    <Stack spacing={2}>
      <Card className="panel">
        <Stack direction="row" className="panel-header">
          <Typography component="h2" variant="h6">
            部屋情報
          </Typography>
          <Button
            startIcon={<EditOutlined />}
            disabled={archived}
            onClick={editSettings}
          >
            部屋情報を編集
          </Button>
        </Stack>
        <Box component="dl" className="property-list">
          <div>
            <Typography component="dt" color="text.secondary">
              部屋名
            </Typography>
            <Typography component="dd">{view.room.name}</Typography>
          </div>
          <div>
            <Typography component="dt" color="text.secondary">
              部屋ID
            </Typography>
            <Typography component="dd">{view.room.id}</Typography>
          </div>
          <div>
            <Typography component="dt" color="text.secondary">
              作成日時
            </Typography>
            <Typography component="dd">
              {dateTime(view.room.created_at)}
            </Typography>
          </div>
        </Box>
      </Card>
      <Card className="panel">
        <Stack direction="row" className="panel-header">
          <Typography component="h2" variant="h6">
            メンバー
          </Typography>
          <Button
            startIcon={<AddRounded />}
            disabled={archived || view.members.length >= 100}
            onClick={() => editMember()}
          >
            メンバーを追加
          </Button>
        </Stack>
        <Stack divider={<Divider />} className="panel-list">
          {view.members.map((member) => (
            <Stack key={member.id} direction="row" className="list-row">
              <TraqAvatar username={member.traq_name} />
              <Typography sx={{ flex: 1, overflowWrap: 'anywhere' }}>
                {member.name}
                {member.traq_name && (
                  <Typography
                    component="span"
                    variant="body2"
                    color="text.secondary"
                    sx={{ ml: 1 }}
                  >
                    @{member.traq_name}
                  </Typography>
                )}
              </Typography>
              <Tooltip title="メンバーを編集">
                <span>
                  <IconButton
                    aria-label={`${member.name}を編集`}
                    onClick={() => editMember(member)}
                    disabled={archived}
                    size="small"
                  >
                    <EditOutlined fontSize="small" />
                  </IconButton>
                </span>
              </Tooltip>
            </Stack>
          ))}
        </Stack>
      </Card>
      <Card className="panel">
        <Stack direction="row" className="panel-header">
          <Typography component="h2" variant="h6">
            アーカイブ
          </Typography>
          <Button
            startIcon={archived ? <UnarchiveOutlined /> : <ArchiveOutlined />}
            onClick={archive}
          >
            {archived ? 'アーカイブ解除' : 'アーカイブする'}
          </Button>
        </Stack>
        {view.archive_history.length ? (
          <details className="form-disclosure archive-history">
            <Typography component="summary" variant="body2">
              アーカイブ履歴を見る
            </Typography>
            <Stack divider={<Divider />} className="panel-list">
              {view.archive_history.map((event, index) => (
                <Stack
                  key={`${event.at}-${index}`}
                  direction="row"
                  className="list-row"
                >
                  <Typography sx={{ flex: 1 }}>
                    {event.archived ? 'アーカイブ' : 'アーカイブ解除'}
                  </Typography>
                  <Typography color="text.secondary" variant="body2">
                    {dateTime(event.at)}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </details>
        ) : (
          <Typography
            variant="body2"
            color="text.secondary"
            className="panel-note"
          >
            アーカイブした部屋は閲覧専用になり、部屋一覧の通常表示から外れます。
          </Typography>
        )}
      </Card>
    </Stack>
  );
}
