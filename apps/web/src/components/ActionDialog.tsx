import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { errorMessage } from '@/api';

export function ActionDialog({
  title,
  description,
  label,
  danger,
  action,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  label: string;
  danger?: boolean;
  action: () => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}) {
  const mutation = useMutation({ mutationFn: action, onSuccess: onDone });
  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={mutation.isPending ? undefined : onClose}
      aria-labelledby="confirm-title"
    >
      <DialogTitle id="confirm-title">{title}</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5}>
          {mutation.isError && (
            <Alert severity="error">{errorMessage(mutation.error)}</Alert>
          )}
          <Typography color="text.secondary">{description}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={mutation.isPending} autoFocus>
          キャンセル
        </Button>
        <Button
          onClick={() => mutation.mutate()}
          disabled={mutation.isPending}
          variant="contained"
          color={danger ? 'error' : 'primary'}
        >
          {mutation.isPending ? '処理中…' : label}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
