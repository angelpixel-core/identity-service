import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  M3ChevronDownIcon,
  M3ClearCrossIcon,
  M3CopyStatusIcon,
  M3LiveRecIcon,
  M3RailIcon,
  M3RailIconName,
  M3SyncRefreshIcon,
} from './M3Icons';
import { M3Card, M3Chip } from '../M3Primitives';

const RAIL_ICON_NAMES: readonly M3RailIconName[] = [
  'posture',
  'vault',
  'audit',
  'sre',
  'bindings',
  'policies',
];

const meta: Meta<typeof M3CopyStatusIcon> = {
  title: 'Design System M3/Icons',
  component: M3CopyStatusIcon,
};

export default meta;
type Story = StoryObj<typeof M3CopyStatusIcon>;

export const ActionAndStatusIcons: Story = {
  render: () => (
    <M3Card variant="outlined">
      <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', width: 20 }}>
          <M3CopyStatusIcon copied={false} />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', width: 20 }}>
          <M3CopyStatusIcon copied={true} />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
          <M3ChevronDownIcon size={16} />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', width: 20 }}>
          <M3LiveRecIcon />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', width: 20 }}>
          <M3SyncRefreshIcon />
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', width: 20 }}>
          <M3ClearCrossIcon />
        </span>
      </div>
    </M3Card>
  ),
};

export const NavigationRailIcons: Story = {
  render: () => (
    <M3Card variant="elevated">
      <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
        {RAIL_ICON_NAMES.map((name) => (
          <div
            key={name}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.4rem 0.65rem',
            }}
          >
            <span style={{ width: 20, height: 20, display: 'inline-flex' }}>
              <M3RailIcon name={name} />
            </span>
            <M3Chip label={name} tone="neutral" />
          </div>
        ))}
      </div>
    </M3Card>
  ),
};
