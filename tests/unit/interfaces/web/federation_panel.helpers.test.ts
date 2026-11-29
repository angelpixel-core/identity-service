import {
  buildLiveRedirectUri,
  defaultDevCodeForProvider,
  requireDevRedirectUri,
  resolveEffectiveRedirectUri,
} from '@interfaces/web/client/contexts/auth/ui/components/FederationPanel/federation_panel.helpers';
import { requireWebEnv } from '@interfaces/web/client/shared/config/web_runtime_config';

describe('federation_panel.helpers (fail-closed defaults)', () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('requireWebEnv throws an explicit Error when env var is missing or empty', () => {
    delete process.env.VITE_FEDERATION_DEV_REDIRECT_URI;
    expect(() => requireWebEnv('VITE_FEDERATION_DEV_REDIRECT_URI')).toThrow(
      'Missing required web configuration: VITE_FEDERATION_DEV_REDIRECT_URI'
    );

    process.env.VITE_FEDERATION_DEV_REDIRECT_URI = '   ';
    expect(() => requireWebEnv('VITE_FEDERATION_DEV_REDIRECT_URI')).toThrow(
      'Missing required web configuration: VITE_FEDERATION_DEV_REDIRECT_URI'
    );
  });

  it('requireDevRedirectUri returns configured env or explicit override', () => {
    process.env.VITE_FEDERATION_DEV_REDIRECT_URI = 'https://dev.example.test/cb';
    expect(requireDevRedirectUri()).toBe('https://dev.example.test/cb');
    expect(requireDevRedirectUri('https://override.test/cb')).toBe('https://override.test/cb');
  });

  it('buildLiveRedirectUri throws when window.location.origin is unavailable and builds URI when provided', () => {
    expect(() => buildLiveRedirectUri('google')).toThrow(
      'Cannot resolve live federation redirect URI without window.location.origin'
    );
    expect(buildLiveRedirectUri('google', 'https://auth.example.com')).toBe(
      'https://auth.example.com/api/v1/auth/federation/google/callback'
    );
  });

  it('defaultDevCodeForProvider returns empty in live mode and throws if unset in dev mode', () => {
    delete process.env.VITE_FEDERATION_DEV_CODE_GOOGLE;
    delete process.env.VITE_FEDERATION_DEV_CODE_MICROSOFT;

    expect(defaultDevCodeForProvider(true, 'google')).toBe('');
    expect(() => defaultDevCodeForProvider(false, 'google')).toThrow(
      'Missing required web configuration: VITE_FEDERATION_DEV_CODE_GOOGLE'
    );
    expect(() => defaultDevCodeForProvider(false, 'microsoft')).toThrow(
      'Missing required web configuration: VITE_FEDERATION_DEV_CODE_MICROSOFT'
    );

    process.env.VITE_FEDERATION_DEV_CODE_GOOGLE = 'custom_google_code';
    expect(defaultDevCodeForProvider(false, 'google')).toBe('custom_google_code');
  });

  it('resolveEffectiveRedirectUri keeps non-live URI unchanged', () => {
    expect(resolveEffectiveRedirectUri(false, 'https://dev.example.test/cb', 'google')).toBe(
      'https://dev.example.test/cb'
    );
  });
});
