import type { Meta, StoryObj } from '@storybook/react-vite';
import { BoundedShell } from './BoundedShell';
import type { AuthSession } from '../../contexts/identity/domain/types';

const tenantSession: AuthSession = {
  token: 'demo-tenant-jwt',
  userId: 'usr-acme-01',
  email: 'admin@acme-corp.com',
  tenantId: 'acme-corp',
  roles: ['tenant_admin'],
};

const rootSession: AuthSession = {
  token: 'demo-root-jwt',
  userId: 'usr-superadmin-01',
  email: 'secadmin@angelpixel.io',
  tenantId: 'system',
  roles: ['superadmin'],
};

const meta: Meta<typeof BoundedShell> = {
  title: 'Shell/BoundedShell',
  component: BoundedShell,
  parameters: {
    layout: 'fullscreen',
  },
};

export default meta;
type Story = StoryObj<typeof BoundedShell>;

export const UnauthenticatedAuthSurface: Story = {
  args: {
    session: null,
    pathname: '/auth',
    children: <div>Contenido del Portal /auth</div>,
  },
};

export const CommercialTenantWorkspace: Story = {
  args: {
    session: tenantSession,
    pathname: '/tenant',
    children: <div>Contenido del Workspace /tenant (acme-corp)</div>,
  },
};

export const RootPlatformGovernance: Story = {
  args: {
    session: rootSession,
    pathname: '/platform',
    activePlatformTab: 'posture',
    children: <div>Contenido de la Consola Root /platform (ADR-0009)</div>,
  },
};

export const PlatformBlockedForCommercialTenant: Story = {
  args: {
    session: tenantSession,
    pathname: '/platform',
    children: <div>No debe renderizarse cuando falta privilegio Root</div>,
  },
};
