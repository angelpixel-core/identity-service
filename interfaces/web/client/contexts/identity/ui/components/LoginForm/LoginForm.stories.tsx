import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoginForm } from './LoginForm';
import type { AuthApiClient } from '../../../data/identity.api';
import type { AuthSession } from '../../../domain/types';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const mockAuthClient: AuthApiClient = {
  register: async (creds) => ({
    token: 'mock-jwt-token',
    userId: 'usr-demo-01',
    email: creds.email,
    tenantId: creds.tenantId,
  }),
  login: async (creds): Promise<AuthSession> => ({
    token: 'mock-jwt-login-token',
    userId: 'usr-demo-01',
    email: creds.email,
    tenantId: creds.tenantId,
    roles: ['member'],
  }),
};

const meta: Meta<typeof LoginForm> = {
  title: 'Identity/LoginForm',
  component: LoginForm,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 460, margin: '0 auto' }}>
        <M3Card variant="elevated">
          <Story />
        </M3Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof LoginForm>;

export const Default: Story = {
  args: {
    defaultTenantId: 'acme-corp',
    apiClient: mockAuthClient,
    onSuccess: () => {},
  },
};

export const WithPasskeysEnabled: Story = {
  args: {
    defaultTenantId: 'acme-corp',
    passkeysEnabled: true,
    clientId: 'portal-web',
    apiClient: mockAuthClient,
    onSuccess: () => {},
  },
};

export const DisabledByPolicy: Story = {
  args: {
    defaultTenantId: 'acme-corp',
    disabled: true,
    apiClient: mockAuthClient,
  },
};
