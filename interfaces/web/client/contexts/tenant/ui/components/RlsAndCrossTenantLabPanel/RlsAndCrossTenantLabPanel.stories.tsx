import type { Meta, StoryObj } from '@storybook/react-vite';
import { RlsAndCrossTenantLabPanel } from './RlsAndCrossTenantLabPanel';
import type { AuthSession } from '../../../../identity/domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const tenantAdminSession: AuthSession = {
  token: 'demo-tenant-admin-jwt',
  userId: 'usr-admin-01',
  email: 'admin@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['tenant_admin'],
};

const meta: Meta<typeof RlsAndCrossTenantLabPanel> = {
  title: 'Tenant/RlsAndCrossTenantLabPanel',
  component: RlsAndCrossTenantLabPanel,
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
type Story = StoryObj<typeof RlsAndCrossTenantLabPanel>;

export const Default: Story = {
  args: {
    session: tenantAdminSession,
  },
};
