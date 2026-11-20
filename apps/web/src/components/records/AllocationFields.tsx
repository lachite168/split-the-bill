import type { SplitMode } from '@/api';
import { splitLabels, yen } from '@/lib/format';
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import type { RecordDraft } from './useRecordDraft';

export default function AllocationFields({
  draft,
  disabled,
}: {
  draft: RecordDraft;
  disabled: boolean;
}) {
  const {
    mode,
    selected,
    shares,
    setShares,
    fixedTotal,
    options,
    targetLabel,
    selectMode,
  } = draft;
  return (
    <Stack spacing={1}>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Typography variant="subtitle2">{targetLabel}</Typography>
        <Button
          size="small"
          onClick={() =>
            setShares(
              selected === options.members.length
                ? {}
                : Object.fromEntries(
                    options.members.map((member) => [
                      member.id,
                      shares[member.id] ?? (mode === 'ratio' ? '1' : ''),
                    ]),
                  ),
            )
          }
        >
          {selected === options.members.length ? '選択を解除' : '全員選択'}
        </Button>
      </Stack>
      <ToggleButtonGroup
        size="small"
        value={mode}
        exclusive
        fullWidth
        aria-label="配分方法"
        disabled={disabled}
        onChange={(_event, value: SplitMode | null) => {
          if (value !== null) selectMode(value);
        }}
      >
        {Object.entries(splitLabels).map(([key, label]) => (
          <ToggleButton key={key} value={key}>
            {label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <Box className="allocation-list">
        {options.members.map((member) => {
          const checked = Object.hasOwn(shares, member.id);
          return (
            <Stack key={member.id} direction="row" className="allocation-row">
              <FormControlLabel
                label={member.name}
                control={
                  <Checkbox
                    checked={checked}
                    onChange={(event) =>
                      setShares((values) => {
                        if (event.target.checked)
                          return {
                            ...values,
                            [member.id]: mode === 'ratio' ? '1' : '',
                          };
                        const updated = { ...values };
                        delete updated[member.id];
                        return updated;
                      })
                    }
                  />
                }
              />
              {checked && mode !== 'equal' && (
                <TextField
                  size="small"
                  type="text"
                  sx={{ width: 120, my: 0.5 }}
                  value={shares[member.id]}
                  onChange={(event) =>
                    setShares((values) => ({
                      ...values,
                      [member.id]: event.target.value,
                    }))
                  }
                  slotProps={{
                    htmlInput: {
                      inputMode: 'numeric',
                      'aria-label': `${member.name}の${mode === 'fixed' ? '配分額' : '比率'}`,
                    },
                  }}
                />
              )}
            </Stack>
          );
        })}
      </Box>
      {mode === 'fixed' && (
        <Typography variant="body2" color="text.secondary">
          指定した合計 {yen(fixedTotal)}
        </Typography>
      )}
    </Stack>
  );
}
