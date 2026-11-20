import { useQuery } from '@tanstack/react-query';
import {
  Autocomplete,
  createFilterOptions,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { api, errorMessage, type TraqUser } from '@/api';
import TraqAvatar from '@/components/TraqAvatar';

export const filterTraqUsers = createFilterOptions<TraqUser>({ limit: 40 });

export function traqLabel(user: TraqUser) {
  return user.displayName.trim()
    ? `${user.displayName} (@${user.name})`
    : `@${user.name}`;
}

export function useTraqUsers() {
  return useQuery({
    queryKey: ['traq-users'],
    queryFn: ({ signal }) => api.users(signal),
    staleTime: 60_000,
  });
}

export function TraqUserOption({ user }: { user: TraqUser }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <TraqAvatar username={user.name} size={24} />
      <Typography component="span" variant="body2">
        {traqLabel(user)}
      </Typography>
    </Stack>
  );
}

export function TraqUserPicker({
  selected,
  onChange,
  excluded,
}: {
  selected: TraqUser | null;
  onChange: (user: TraqUser | null) => void;
  excluded: ReadonlySet<string>;
}) {
  const users = useTraqUsers();
  return (
    <Autocomplete
      options={(users.data ?? []).filter((user) => !excluded.has(user.id))}
      value={selected}
      onChange={(_, user) => onChange(user)}
      getOptionLabel={traqLabel}
      filterOptions={filterTraqUsers}
      getOptionKey={(user) => user.id}
      isOptionEqualToValue={(user, value) => user.id === value.id}
      loading={users.isPending}
      loadingText="読み込み中…"
      noOptionsText="ユーザーが見つかりません"
      renderOption={({ key, ...props }, user) => (
        <li key={key} {...props}>
          <TraqUserOption user={user} />
        </li>
      )}
      renderInput={(params) => (
        <TextField
          {...params}
          label="traQユーザー"
          error={users.isError}
          helperText={users.error && errorMessage(users.error)}
        />
      )}
    />
  );
}
