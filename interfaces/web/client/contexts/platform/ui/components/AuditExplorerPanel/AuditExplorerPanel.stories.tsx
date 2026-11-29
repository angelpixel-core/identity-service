import type { Meta, StoryObj } from '@storybook/react-vite';
import { AuditExplorerPanel } from './AuditExplorerPanel';
import type { AuthSession } from '../../../../identity/domain/types';

const rootSession: AuthSession = {
  token: 'demo-root-jwt',
  userId: 'usr-superadmin-01',
  email: 'secadmin@angelpixel.io',
  tenantId: 'system',
  roles: ['superadmin'],
};

const meta: Meta<typeof AuditExplorerPanel> = {
  title: 'Platform/AuditExplorerPanel',
  component: AuditExplorerPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 880, margin: '0 auto' }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AuditExplorerPanel>;

export const Default: Story = {
  args: {
    session: rootSession,
  },
};
