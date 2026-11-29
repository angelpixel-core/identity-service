import type { Meta, StoryObj } from '@storybook/react-vite';
import { TenantPoliciesPanel } from './TenantPoliciesPanel';
import type { AuthSession } from '../../../../identity/domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const rootSession: AuthSession = {
  token: 'demo-root-jwt',
  userId: 'usr-superadmin-01',
  email: 'secadmin@angelpixel.io',
  tenantId: 'system',
  roles: ['superadmin'],
};

const meta: Meta<typeof TenantPoliciesPanel> = {
  title: 'Platform/TenantPoliciesPanel',
  component: TenantPoliciesPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        <M3Card variant="outlined">
          <Story />
        </M3Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof TenantPoliciesPanel>;

export const Default: Story = {
  args: {
    session: rootSession,
  },
};
