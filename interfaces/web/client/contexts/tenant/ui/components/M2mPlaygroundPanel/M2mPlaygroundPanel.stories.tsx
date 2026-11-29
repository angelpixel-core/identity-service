import type { Meta, StoryObj } from '@storybook/react-vite';
import { M2mPlaygroundPanel } from './M2mPlaygroundPanel';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const meta: Meta<typeof M2mPlaygroundPanel> = {
  title: 'Tenant/M2mPlaygroundPanel',
  component: M2mPlaygroundPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 640, margin: '0 auto' }}>
        <M3Card variant="outlined">
          <Story />
        </M3Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof M2mPlaygroundPanel>;

export const Default: Story = {};
