import {
  Alert,
  Description,
  Input,
  Label,
  ListBox,
  Modal,
  Select,
  TextField,
} from '@heroui/react';
import type { ComponentProps, ReactNode } from 'react';

const iconPaths = {
  plus: 'M12 5v14M5 12h14',
  'arrow-left': 'm12 5-7 7 7 7M5 12h14',
  'arrow-right': 'm12 5 7 7-7 7M5 12h14',
  archive: 'M4 8h16v12H4zM3 4h18v4H3zM10 12h4',
  unarchive: 'M4 8h16v12H4zM3 4h18v4H3zM12 17v-6m-3 3 3-3 3 3',
  split: 'M12 20v-5c0-4 2-7 6-10M12 15c0-4-2-7-6-10M6 10V5h5m2 0h5v5',
  'chevron-right': 'm9 18 6-6-6-6',
  'chevron-down': 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M18 6 6 18',
  copy: 'M9 9h11v11H9zM15 9V4H4v11h5',
  moon: 'M20 14a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  edit: 'm14 6 4 4M4 20l4-1 12-12-3-3L5 16l-1 4Z',
  link: 'm10 14 4-4m-6 6-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-1 1',
  'log-in': 'M14 4h5v16h-5M3 12h12m-4-4 4 4-4 4',
  door: 'M5 21h14M7 21V4h10v17m-3-8h.01',
  payments:
    'M3 6h18v12H3zM8 6c0 3-2 5-5 5m13-5c0 3 2 5 5 5m-13 7c0-3-2-5-5-5m13 5c0-3 2-5 5-5m-7-1a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  people:
    'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m14-6a4 4 0 0 1 4 4v2M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm4-3a3 3 0 0 1 0 6',
  person:
    'M5 20v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  receipt: 'M5 3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2-3 2V3Zm4 6h6m-6 4h6',
  refresh: 'M20 4v5h-5M4 20v-5h5M20 9A8 8 0 0 0 6 6M4 15a8 8 0 0 0 14 3',
  replay: 'M4 4v5h5M4 9a8 8 0 1 1 0 6',
  settings:
    'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2m0 7a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  swap: 'M4 8h15m-4-4 4 4-4 4m5 4H5m4-4-4 4 4 4',
};

export function Icon({
  name,
  size = 'md',
  className,
}: {
  name: keyof typeof iconPaths;
  size?: 'sm' | 'md';
  className?: string;
}) {
  const pixels = size === 'sm' ? 16 : 20;
  return (
    <svg
      aria-hidden="true"
      className={className}
      width={pixels}
      height={pixels}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[name]} />
    </svg>
  );
}

export function Notice({
  status,
  action,
  className,
  children,
}: {
  status: 'accent' | 'danger' | 'warning' | 'success';
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Alert className={className} status={status}>
      <Alert.Indicator />
      <Alert.Content>
        <div>{children}</div>
      </Alert.Content>
      {action}
    </Alert>
  );
}

export function AppDialog({
  title,
  onClose,
  size = 'sm',
  children,
}: {
  title: ReactNode;
  onClose?: () => void;
  size?: 'sm' | 'md';
  children: ReactNode;
}) {
  return (
    <Modal>
      <Modal.Backdrop
        isOpen
        isDismissable={Boolean(onClose)}
        isKeyboardDismissDisabled={!onClose}
        onOpenChange={(open) => {
          if (!open) onClose?.();
        }}
      >
        <Modal.Container size={size} placement="center" scroll="inside">
          <Modal.Dialog className="app-dialog">
            <Modal.Header>
              <Modal.Heading className="wrap-anywhere">{title}</Modal.Heading>
            </Modal.Header>
            {children}
          </Modal.Dialog>
        </Modal.Container>
      </Modal.Backdrop>
    </Modal>
  );
}

type FieldProps = Omit<
  ComponentProps<typeof Input>,
  'className' | 'children'
> & {
  className?: string;
  label?: string;
  description?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
  readOnly?: boolean;
};

export function Field({
  label,
  description,
  className,
  isRequired,
  isDisabled,
  readOnly,
  'aria-label': ariaLabel,
  ...input
}: FieldProps) {
  return (
    <TextField
      className={className ?? 'min-w-0 flex-1'}
      aria-label={ariaLabel}
      isRequired={isRequired}
      isDisabled={isDisabled}
      isReadOnly={readOnly}
    >
      {label && <Label>{label}</Label>}
      <Input {...input} />
      {description && <Description>{description}</Description>}
    </TextField>
  );
}

export function FieldSelect({
  label,
  value,
  placeholder,
  options,
  onChange,
  isRequired,
  isDisabled,
}: {
  label: string;
  value: string;
  placeholder?: string;
  options: { id: string; name: string }[];
  onChange: (value: string) => void;
  isRequired?: boolean;
  isDisabled?: boolean;
}) {
  return (
    <Select
      fullWidth
      value={value || null}
      placeholder={placeholder}
      isRequired={isRequired}
      isDisabled={isDisabled}
      onChange={(key) => onChange(typeof key === 'string' ? key : '')}
    >
      <Label>{label}</Label>
      <Select.Trigger>
        <Select.Value />
        <Select.Indicator />
      </Select.Trigger>
      <Select.Popover>
        <ListBox items={options}>
          {(option) => (
            <ListBox.Item id={option.id} textValue={option.name}>
              {option.name}
              <ListBox.ItemIndicator />
            </ListBox.Item>
          )}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}
