import type { Meta, StoryObj } from '@storybook/react-vite';
import { TenantFederatedProvidersPanel } from './TenantFederatedProvidersPanel';
import type { AuthSession } from '../../../../identity/domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const tenantAdminSession: AuthSession = {
  token: 'demo-tenant-admin-jwt',
  userId: 'usr-acme-admin',
  email: 'admin@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['tenant_admin'],
};

const memberSession: AuthSession = {
  token: 'demo-member-jwt',
  userId: 'usr-acme-member',
  email: 'member@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['member'],
};

const rootSession: AuthSession = {
  token: 'demo-root-jwt',
  userId: 'usr-superadmin-01',
  email: 'secadmin@angelpixel.io',
  tenantId: 'system',
  roles: ['superadmin'],
};

const meta: Meta<typeof TenantFederatedProvidersPanel> = {
  title: 'Tenant/TenantFederatedProvidersPanel',
  component: TenantFederatedProvidersPanel,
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
type Story = StoryObj<typeof TenantFederatedProvidersPanel>;

export const TenantAdminManage: Story = {
  args: {
    session: tenantAdminSession,
  },
};

export const MemberReadOnly: Story = {
  args: {
    session: memberSession,
  },
};

export const PlatformCrossTenant: Story = {
  args: {
    session: rootSession,
    allowTenantSwitch: true,
  },
};
