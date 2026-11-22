import { Icon } from '@/components/ui';
import { Link as RouterLink } from 'react-router-dom';

export default function BackLink() {
  return (
    <RouterLink to="/" className="self-start text-muted back-link">
      <Icon name="arrow-left" />
      ホーム
    </RouterLink>
  );
}
