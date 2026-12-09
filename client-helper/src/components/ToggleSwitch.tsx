import React, { useId } from 'react';
import { CornerDownRight } from 'lucide-react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  meta?: React.ReactNode;
  accent?: 'gold' | 'teal' | 'crimson';
  disabled?: boolean;
  nested?: boolean;
  nestLevel?: 0 | 1 | 2;
}

const ACCENT_MAP: Record<NonNullable<ToggleSwitchProps['accent']>, string> = {
  gold: '#c89b3c',
  teal: '#0ac8b9',
  crimson: '#e04f5f',
};

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  meta,
  accent = 'gold',
  disabled = false,
  nested = false,
  nestLevel,
}) => {
  const labelId = useId();
  const activeColor = ACCENT_MAP[accent];
  const depth = nestLevel ?? (nested ? 1 : 0);
  const isChild = depth > 0;

  const handleToggle = () => {
    if (disabled) return;
    onChange(!checked);
  };

  return (
    <div
      className={`flex items-center justify-between gap-4 pr-1 transition-opacity ${
        depth === 2
          ? 'pl-11 pt-0.5 pb-3.5'
          : depth === 1
            ? 'pl-5 pt-0.5 pb-3'
            : 'py-3.5'
      } ${disabled ? 'opacity-45' : ''}`}
    >
      <div className="min-w-0 flex-1 flex items-start gap-2.5">
        {isChild && (
          <CornerDownRight
            className="w-3.5 h-3.5 mt-1 shrink-0 transition-colors"
            style={{
              color: disabled ? '#555861' : checked ? activeColor : '#636770',
            }}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              id={labelId}
              onClick={handleToggle}
              className={`font-semibold leading-snug ${
                isChild ? 'text-sm' : 'text-[15px]'
              } ${
                disabled
                  ? 'text-[#8f949e] cursor-not-allowed'
                  : 'text-[#f0e6d2] cursor-pointer'
              }`}
            >
              {label}
            </span>
            {meta}
          </div>
          {description && (
            <p
              className={`text-[#8f949e] mt-0.5 leading-snug ${
                isChild ? 'text-xs' : 'text-[13px]'
              }`}
            >
              {description}
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        role="switch"
        disabled={disabled}
        aria-checked={checked}
        aria-labelledby={labelId}
        onClick={handleToggle}
        className={`relative inline-flex shrink-0 items-center rounded-full border transition-colors duration-150 ${
          isChild ? 'h-5 w-9' : 'h-6 w-11'
        } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
        style={{
          backgroundColor: disabled
            ? '#1e2024'
            : checked
              ? activeColor
              : '#25272c',
          borderColor: disabled
            ? '#2c2e34'
            : checked
              ? activeColor
              : '#373a42',
        }}
      >
        <span
          className={`pointer-events-none inline-block rounded-full shadow-sm transition-transform duration-150 ${
            isChild ? 'h-3.5 w-3.5' : 'h-4 w-4'
          } ${disabled ? 'bg-[#6d717a]' : 'bg-[#f0e6d2]'}`}
          style={{
            transform: isChild
              ? checked
                ? 'translateX(17px)'
                : 'translateX(2px)'
              : checked
                ? 'translateX(22px)'
                : 'translateX(3px)',
          }}
        />
      </button>
    </div>
  );
};
