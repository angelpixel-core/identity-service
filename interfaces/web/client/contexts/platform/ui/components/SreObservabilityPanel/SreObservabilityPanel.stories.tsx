import type { Meta, StoryObj } from '@storybook/react-vite';
import { SreObservabilityPanel } from './SreObservabilityPanel';

const meta: Meta<typeof SreObservabilityPanel> = {
  title: 'Platform/SreObservabilityPanel',
  component: SreObservabilityPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SreObservabilityPanel>;

export const Default: Story = {};
