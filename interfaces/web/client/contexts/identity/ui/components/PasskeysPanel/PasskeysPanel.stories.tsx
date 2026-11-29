import type { Meta, StoryObj } from '@storybook/react-vite';
import { PasskeysPanel } from './PasskeysPanel';
import type { AuthSession } from '../../../domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const demoSession: AuthSession = {
  token: 'demo-jwt-token',
  userId: 'usr-passkey-01',
  email: 'alice@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['member'],
};

const meta: Meta<typeof PasskeysPanel> = {
  title: 'Identity/PasskeysPanel',
  component: PasskeysPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <M3Card variant="outlined">
          <Story />
        </M3Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof PasskeysPanel>;

export const Default: Story = {
  args: {
    session: demoSession,
    clientId: 'portal-web',
  },
};
