import fs from 'fs';
import path from 'path';
import type { Express, Request, Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import yaml from 'yaml';

function loadOpenApiSpec(yamlPath: string): Record<string, unknown> | null {
  if (!fs.existsSync(yamlPath)) {
    return null;
  }
  try {
    const content = fs.readFileSync(yamlPath, 'utf8');
    return yaml.parse(content) as Record<string, unknown>;
  } catch (err) {
    console.error('Failed to parse openapi.yaml:', err);
    return null;
  }
}

export function registerDocsRoutes(app: Express): void {
  const openApiYamlPath = path.resolve(__dirname, '../../../../../docs/openapi.yaml');
  const openApiSpec = loadOpenApiSpec(openApiYamlPath);
  if (!openApiSpec) {
    return;
  }

  app.get('/api/docs/openapi.json', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json');
    res.json(openApiSpec);
  });
  app.get('/api/docs/openapi.yaml', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/yaml');
    res.sendFile(openApiYamlPath);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
}
