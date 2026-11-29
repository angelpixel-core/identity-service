import type { Meta, StoryObj } from '@storybook/react-vite';
import { ClientRegistryPanel } from './ClientRegistryPanel';
import type { AuthSession } from '../../../../identity/domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const tenantSession: AuthSession = {
  token: 'demo-tenant-jwt',
  userId: 'usr-acme-01',
  email: 'admin@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['tenant_admin'],
};

const meta: Meta<typeof ClientRegistryPanel> = {
  title: 'Tenant/ClientRegistryPanel',
  component: ClientRegistryPanel,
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
type Story = StoryObj<typeof ClientRegistryPanel>;

export const Default: Story = {
  args: {
    session: tenantSession,
    defaultOrigin: 'https://portal.angelpixel.io',
  },
};
