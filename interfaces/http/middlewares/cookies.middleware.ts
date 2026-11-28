import { Request, Response, NextFunction } from 'express';

/**
 * Middleware ligero para parseo de cookies HTTP sin dependencias externas.
 */
export function cookiesMiddleware(req: Request, _res: Response, next: NextFunction): void {
  if (!req.cookies) {
    const cookies: Record<string, string> = {};
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
      for (const cookie of cookieHeader.split(';')) {
        const [name, ...rest] = cookie.trim().split('=');
        if (name) {
          cookies[name] = decodeURIComponent(rest.join('='));
        }
      }
    }
    req.cookies = cookies;
  }
  next();
}
