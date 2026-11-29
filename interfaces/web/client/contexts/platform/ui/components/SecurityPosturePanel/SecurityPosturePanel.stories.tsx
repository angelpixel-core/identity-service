import type { Meta, StoryObj } from '@storybook/react-vite';
import { SecurityPosturePanel } from './SecurityPosturePanel';
import type { AuthSession } from '../../../../identity/domain/types';

const rootSession: AuthSession = {
  token: 'demo-root-jwt',
  userId: 'usr-superadmin-01',
  email: 'secadmin@angelpixel.io',
  tenantId: 'system',
  roles: ['superadmin'],
};

const meta: Meta<typeof SecurityPosturePanel> = {
  title: 'Platform/SecurityPosturePanel',
  component: SecurityPosturePanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SecurityPosturePanel>;

export const Default: Story = {
  args: {
    session: rootSession,
  },
};
