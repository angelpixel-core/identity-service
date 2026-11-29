import type { Request, Response, NextFunction } from 'express';
import type { GetPlatformPostureQueryHandler } from '../../../../../src/contexts/identity/application/slices/governance_security/queries/get_platform_posture/handler';

/**
 * REST Driver Controller: PlatformController (US-26 & ADR-0009)
 * Expone la postura agregada de gobernanza, infraestructura (solo lectura),
 * bóveda criptográfica (metadatos sin secretos), auditoría y observabilidad SRE
 * exclusivamente para operadores del Root Tenant ('system' + rol 'superadmin').
 */
export class PlatformController {
  constructor(private readonly getPostureHandler: GetPlatformPostureQueryHandler) {}

  public getPosture = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const posture = await this.getPostureHandler.execute({
        userId: req.userId ?? null,
        tenantId: req.tenantId ?? null,
        roles: req.userRoles ?? [],
        traceparent: req.header('traceparent') ?? null,
        requestId: req.header('x-request-id') ?? null,
      });

      res.status(200).json(posture);
    } catch (error) {
      next(error);
    }
  };
}
