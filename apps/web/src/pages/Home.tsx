import { Button } from '@heroui/react';
import { Icon } from '@/components/ui';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Session } from '@/api';
import { CreateRoom } from '@/components/rooms/CreateRoom';
import { JoinRoom } from '@/components/rooms/JoinRoom';
import RoomHistory from '@/components/rooms/RoomHistory';
import { useRooms } from '@/store';

const roomActions = [
  {
    key: 'create',
    label: '部屋を作る',
    description: 'メンバーを登録して、支出を記録',
    icon: <Icon name="plus" />,
  },
  {
    key: 'join',
    label: 'IDで入室',
    description: '部屋IDとパスワードで参加',
    icon: <Icon name="log-in" />,
  },
] as const;
export default function Home() {
  const enter = useRooms((state) => state.enter);
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'create' | 'join' | null>(null);
  function open(session: Session) {
    enter(session);
    setDialog(null);
    void navigate(`/rooms/${session.room.id}`);
  }
  return (
    <div className="flex flex-col gap-8 md:gap-12">
      <section className="home-intro" aria-labelledby="home-title">
        <div>
          <h1 id="home-title" className="page-title">
            walican
          </h1>
          <p className="home-description text-muted">
            グループの立替を記録して、割り勘を精算できます。
          </p>
        </div>
        <div className="home-actions">
          {roomActions.map(({ key, label, description, icon }) => (
            <Button
              key={key}
              className={`home-action home-action-${key}`}
              aria-labelledby={`home-action-${key}-label`}
              aria-describedby={`home-action-${key}-description`}
              variant={key === 'create' ? 'primary' : 'secondary'}
              onPress={() => setDialog(key)}
            >
              <span className="section-icon">{icon}</span>
              <span className="home-action-copy">
                <span id={`home-action-${key}-label`} className="font-semibold">
                  {label}
                </span>
                <span id={`home-action-${key}-description`} className="text-sm">
                  {description}
                </span>
              </span>
              <Icon
                className="home-action-arrow"
                name="arrow-right"
                size="sm"
              />
            </Button>
          ))}
        </div>
      </section>

      <RoomHistory />
      {dialog === 'create' && (
        <CreateRoom onClose={() => setDialog(null)} onEnter={open} />
      )}
      {dialog === 'join' && (
        <JoinRoom onClose={() => setDialog(null)} onEnter={open} />
      )}
    </div>
  );
}
