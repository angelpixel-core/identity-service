import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import {
  AuthTokenClaims,
  TokenProviderPort,
} from '@identity/application/ports/security/token_provider_port';

/**
 * Secondary Adapter: JwtTokenAdapter
 * Implementación de TokenProviderPort basada en la especificación RFC 7519 (JSON Web Tokens).
 */
export class JwtTokenAdapter implements TokenProviderPort {
  private readonly secretKey: string;
  private readonly expiresIn: string | number;

  constructor(secretKey: string, expiresIn: string | number = '1h') {
    if (!secretKey || secretKey.trim().length === 0) {
      throw new Error('Secret key must be a non-empty string');
    }
    this.secretKey = secretKey;
    this.expiresIn = expiresIn;
  }

  /**
   * Genera un token JWT firmado criptográficamente con los claims del usuario y tenant.
   */
  public async generateToken(claims: AuthTokenClaims): Promise<string> {
    return new Promise((resolve, reject) => {
      const options: SignOptions = {
        expiresIn: this.expiresIn as SignOptions['expiresIn'],
      };

      jwt.sign(
        {
          userId: claims.userId,
          ...(claims.email ? { email: claims.email } : {}),
          ...(claims.tenantId ? { tenantId: claims.tenantId } : {}),
          ...(claims.roles ? { roles: claims.roles } : {}),
          ...(claims.actorType ? { actorType: claims.actorType } : {}),
          ...(claims.claims || {}),
        },
        this.secretKey,
        options,
        (err, token) => {
          if (err || !token) {
            return reject(err ?? new Error('Failed to generate token'));
          }
          resolve(token);
        }
      );
    });
  }

  private extractExtraClaims(raw: Record<string, unknown>): Record<string, unknown> {
    const extraClaims: Record<string, unknown> = {};
    if (Array.isArray(raw.amr)) extraClaims.amr = raw.amr;
    if (typeof raw.client_id === 'string') extraClaims.client_id = raw.client_id;
    if (typeof raw.kyc_verified === 'boolean') extraClaims.kyc_verified = raw.kyc_verified;
    if (typeof raw.kyc_status === 'string') extraClaims.kyc_status = raw.kyc_status;
    return extraClaims;
  }

  private mapDecodedToAuthClaims(decoded: string | JwtPayload): AuthTokenClaims {
    const payload = decoded as JwtPayload & Partial<AuthTokenClaims>;
    if (!payload.userId || !payload.email || !payload.tenantId) {
      throw new Error('Token payload missing required claims');
    }
    const extraClaims = this.extractExtraClaims(payload as Record<string, unknown>);
    return {
      userId: payload.userId,
      email: payload.email,
      tenantId: payload.tenantId,
      ...(payload.roles && Array.isArray(payload.roles) ? { roles: payload.roles } : {}),
      ...(payload.actorType ? { actorType: payload.actorType } : {}),
      ...(Object.keys(extraClaims).length > 0 ? { claims: extraClaims } : {}),
    };
  }

  /**
   * Verifica la autenticidad y vigencia temporal de un token JWT, retornando sus claims.
   */
  public async verifyToken(token: string): Promise<AuthTokenClaims> {
    return new Promise((resolve, reject) => {
      if (!token || typeof token !== 'string' || token.trim().length === 0) {
        return reject(new Error('Token must be a non-empty string'));
      }

      jwt.verify(token, this.secretKey, (err, decoded) => {
        if (err || !decoded) {
          return reject(err ?? new Error('Invalid token'));
        }
        try {
          resolve(this.mapDecodedToAuthClaims(decoded));
        } catch (mapErr) {
          reject(mapErr);
        }
      });
    });
  }
}

