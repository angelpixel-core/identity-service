import type { Meta, StoryObj } from '@storybook/react-vite';
import { KycVerificationPanel } from './KycVerificationPanel';
import type { AuthSession } from '../../../domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const demoSession: AuthSession = {
  token: 'demo-jwt-token',
  userId: 'usr-kyc-01',
  email: 'bob@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['member'],
};

const meta: Meta<typeof KycVerificationPanel> = {
  title: 'Identity/KycVerificationPanel',
  component: KycVerificationPanel,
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
type Story = StoryObj<typeof KycVerificationPanel>;

export const OptionalKyc: Story = {
  args: {
    session: demoSession,
    kycRequired: false,
    kycMinLevel: 'basic',
  },
};

export const RequiredBiometricLiveness: Story = {
  args: {
    session: demoSession,
    kycRequired: true,
    kycMinLevel: 'biometric_liveness',
  },
};
