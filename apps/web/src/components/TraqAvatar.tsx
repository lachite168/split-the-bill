import { Avatar } from '@mui/material';
import { PersonOutlineRounded } from '@mui/icons-material';

export default function TraqAvatar({
  username,
  size = 28,
}: {
  username?: string;
  size?: number;
}) {
  return (
    <Avatar
      alt=""
      src={
        username
          ? `https://q.trap.jp/api/v3/public/icon/${encodeURIComponent(username)}`
          : undefined
      }
      slotProps={{ img: { referrerPolicy: 'no-referrer', loading: 'lazy' } }}
      sx={{ width: size, height: size }}
    >
      <PersonOutlineRounded fontSize="small" />
    </Avatar>
  );
}
