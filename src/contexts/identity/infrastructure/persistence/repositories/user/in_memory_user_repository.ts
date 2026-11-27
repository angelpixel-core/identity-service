import { UserRepositoryPort } from '../../../../domain/ports/repositories/user_repository_port';
import { User } from '../../../../domain/entities/user/aggregate';
import { Email } from '../../../../domain/value_objects/email/value';
import { TenantId } from '../../../../domain/value_objects/tenant_id/value';

/**
 * Implementación en memoria del repositorio de usuarios para testing e inicialización desacoplada.
 */
export class InMemoryUserRepository implements UserRepositoryPort {
  private readonly users: Map<string, User> = new Map();

  public async save(user: User): Promise<void> {
    const key = `${user.getTenantId().getValue()}:${user.getId()}`;
    this.users.set(key, user);
  }

  public async findByEmail(email: Email, tenantId: TenantId): Promise<User | null> {
    for (const user of this.users.values()) {
      if (
        user.getTenantId().equals(tenantId) &&
        user.getEmail().equals(email)
      ) {
        return user;
      }
    }
    return null;
  }

  public async findById(id: string, tenantId: TenantId): Promise<User | null> {
    const key = `${tenantId.getValue()}:${id}`;
    return this.users.get(key) ?? null;
  }

  public async delete(id: string, tenantId: TenantId): Promise<boolean> {
    const key = `${tenantId.getValue()}:${id}`;
    return this.users.delete(key);
  }
}
