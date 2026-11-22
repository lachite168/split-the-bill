import {
  Button,
  ToggleButton,
  ToggleButtonGroup,
  Checkbox,
} from '@heroui/react';
import { Field } from '@/components/ui';
import type { SplitMode } from '@/api';
import { splitLabels, yen } from '@/lib/format';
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
    <div className="flex flex-col gap-2">
      <div className="items-center justify-between flex">
        <p className="text-sm font-semibold">{targetLabel}</p>
        <Button
          size="sm"
          isDisabled={disabled}
          variant="tertiary"
          onPress={() =>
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
      </div>
      <ToggleButtonGroup
        size="sm"
        selectedKeys={[mode]}
        disallowEmptySelection
        fullWidth
        aria-label="配分方法"
        isDisabled={disabled}
        onSelectionChange={(keys) => {
          const [value] = keys;
          if (typeof value === 'string' && Object.hasOwn(splitLabels, value)) {
            selectMode(value as SplitMode);
          }
        }}
      >
        {Object.entries(splitLabels).map(([key, label]) => (
          <ToggleButton key={key} id={key}>
            {label}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      <div className="allocation-list">
        {options.members.map((member) => {
          const checked = Object.hasOwn(shares, member.id);
          return (
            <div key={member.id} className="allocation-row flex">
              <Checkbox
                isSelected={checked}
                isDisabled={disabled}
                onChange={(selected) =>
                  setShares((values) => {
                    if (selected)
                      return {
                        ...values,
                        [member.id]: mode === 'ratio' ? '1' : '',
                      };
                    const updated = { ...values };
                    delete updated[member.id];
                    return updated;
                  })
                }
              >
                <Checkbox.Content>
                  <Checkbox.Control>
                    <Checkbox.Indicator />
                  </Checkbox.Control>
                  <span className="wrap-anywhere">{member.name}</span>
                </Checkbox.Content>
              </Checkbox>
              {checked && mode !== 'equal' && (
                <Field
                  isDisabled={disabled}
                  value={shares[member.id]}
                  onChange={(event) =>
                    setShares((values) => ({
                      ...values,
                      [member.id]: event.target.value,
                    }))
                  }
                  className="w-[120px] my-1"
                  inputMode="numeric"
                  aria-label={`${member.name}の${mode === 'fixed' ? '配分額' : '比率'}`}
                />
              )}
            </div>
          );
        })}
      </div>
      {mode === 'fixed' && (
        <p className="text-sm text-muted">指定した合計 {yen(fixedTotal)}</p>
      )}
    </div>
  );
}
