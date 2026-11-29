import type { Meta, StoryObj } from '@storybook/react-vite';
import { FederationPanel } from './FederationPanel';
import { M3Card } from '../../../../../design-system/components/M3Primitives';

const meta: Meta<typeof FederationPanel> = {
  title: 'Auth/FederationPanel',
  component: FederationPanel,
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 680, margin: '0 auto' }}>
        <M3Card variant="outlined">
          <Story />
        </M3Card>
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof FederationPanel>;

export const DefaultProviders: Story = {
  args: {
    defaultTenantId: 'acme-corp',
    defaultRedirectUri: 'https://portal.angelpixel.io/callback',
    defaultDevCodes: {
      google: 'dev_google_jit_2026',
      microsoft: 'dev_microsoft_jit_2026',
    },
    onFederatedSession: () => {},
  },
};

export const WithCustomTenantIdps: Story = {
  args: {
    defaultTenantId: 'acme-corp',
    defaultRedirectUri: 'https://portal.angelpixel.io/callback',
    defaultDevCodes: {
      google: 'dev_google_jit_2026',
      microsoft: 'dev_microsoft_jit_2026',
    },
    federatedProviders: [
      { id: 'google', displayName: 'Google', protocol: 'oidc' },
      { id: 'okta-corp', displayName: 'Okta Corporate SSO', protocol: 'oidc' },
      { id: 'azure-b2b', displayName: 'Entra ID B2B', protocol: 'oidc' },
    ],
    onFederatedSession: () => {},
  },
};
