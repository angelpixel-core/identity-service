import type { Meta, StoryObj } from '@storybook/react-vite';
import { PkceAndSessionsPanel } from './PkceAndSessionsPanel';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const meta: Meta<typeof PkceAndSessionsPanel> = {
  title: 'Auth/PkceAndSessionsPanel',
  component: PkceAndSessionsPanel,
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
type Story = StoryObj<typeof PkceAndSessionsPanel>;

export const Default: Story = {
  args: {
    defaultRedirectUri: 'https://portal.angelpixel.io/callback',
  },
};
