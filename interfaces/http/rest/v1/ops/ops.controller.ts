import { Request, Response } from 'express';
import { RefreshSession } from '../../../../../src/contexts/identity/domain/entities/refresh_session/aggregate';
import { RefreshSessionRepositoryPort } from '../../../../../src/contexts/identity/domain/ports/repositories/refresh_session_repository_port';

/**
 * REST Driver Controller: OpsController (Dev/Test Operations)
 */
export class OpsController {
  constructor(private readonly refreshSessionRepository: RefreshSessionRepositoryPort) {}

  public reseedDevSessions = async (_req: Request, res: Response): Promise<void> => {
    if (process.env.NODE_ENV === 'production') {
      res.status(403).json({
        error: 'forbidden',
        message: 'Not available in production environment',
      });
      return;
    }

    const { session: devSession } = RefreshSession.create({
      familyId: 'fam-portal-web-dev',
      userId: 'usr_01J00000000000000000000001',
      tenantId: 'acme-corp',
      clientId: 'portal-web',
      plainToken: 'seed_refresh_token_portal_web_dev_2026',
    });
    await this.refreshSessionRepository.save(devSession);

    res.status(200).json({
      message: 'Dev refresh session re-seeded successfully',
      client_id: 'portal-web',
      refresh_token: 'seed_refresh_token_portal_web_dev_2026',
    });
  };
}
