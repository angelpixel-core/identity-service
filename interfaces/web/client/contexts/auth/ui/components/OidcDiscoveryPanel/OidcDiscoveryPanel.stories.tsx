import type { Meta, StoryObj } from '@storybook/react-vite';
import { OidcDiscoveryPanel } from './OidcDiscoveryPanel';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const meta: Meta<typeof OidcDiscoveryPanel> = {
  title: 'Auth/OidcDiscoveryPanel',
  component: OidcDiscoveryPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <M3Card variant="outlined">
          <Story />
        </M3Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof OidcDiscoveryPanel>;

export const Default: Story = {};
