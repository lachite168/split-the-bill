import { Notice } from '@/components/ui';
import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import AuthorizedRoom from '@/components/rooms/AuthorizedRoom';
import BackLink from '@/components/rooms/RoomBackLink';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import { roomCode } from '@/lib/format';
import { useRooms } from '@/store';

export default function Room() {
  const { id = '' } = useParams();
  const normalized = id.toLowerCase();
  const token = useRooms((state) => state.rooms[normalized]?.session?.token);
  const enter = useRooms((state) => state.enter);
  const navigate = useNavigate();
  useEffect(() => {
    if (id !== normalized && roomCode.test(id)) {
      void navigate(`/rooms/${normalized}`, {
        replace: true,
      });
    }
  }, [id, navigate, normalized]);
  if (!roomCode.test(id))
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <Notice status="danger">部屋IDの形式が正しくありません。</Notice>
      </div>
    );
  if (token)
    return (
      <AuthorizedRoom
        key={`${normalized}:${token}`}
        id={normalized}
        token={token}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      <BackLink />
      <JoinRoom
        key={normalized}
        id={normalized}
        onEnter={enter}
        onClose={() => {
          void navigate('/');
        }}
      />
    </div>
  );
}
