import type { Member } from '@/api';

export function memberName(members: Member[], id: string) {
  return members.find((member) => member.id === id)?.name ?? 'メンバー';
}
