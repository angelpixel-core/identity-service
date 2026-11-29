import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const distDir = path.join(rootDir, 'dist');

const ALIAS_MAP = [
  ['@identity/domain/', path.join(distDir, 'src/contexts/identity/domain')],
  ['@identity/application/', path.join(distDir, 'src/contexts/identity/application')],
  ['@identity/infrastructure/', path.join(distDir, 'src/contexts/identity/infrastructure')],
  ['@interfaces/', path.join(distDir, 'interfaces')],
  ['@shared/', path.join(distDir, 'src/contexts/shared')],
];

function resolveRelativeImport(fromFile, spec) {
  for (const [prefix, targetBaseDir] of ALIAS_MAP) {
    if (spec.startsWith(prefix)) {
      const rest = spec.slice(prefix.length);
      const targetPath = path.join(targetBaseDir, rest);
      let rel = path.relative(path.dirname(fromFile), targetPath).split(path.sep).join('/');
      if (!rel.startsWith('.')) {
        rel = `./${rel}`;
      }
      return rel;
    }
  }
  return spec;
}

function rewriteFileAliases(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  const rewritten = original
    .replace(
      /require\((['"])(@(?:identity\/(?:domain|application|infrastructure)|interfaces|shared)\/[^'"]+)\1\)/g,
      (_match, quote, spec) => `require(${quote}${resolveRelativeImport(filePath, spec)}${quote})`
    )
    .replace(
      /from\s+(['"])(@(?:identity\/(?:domain|application|infrastructure)|interfaces|shared)\/[^'"]+)\1/g,
      (_match, quote, spec) => `from ${quote}${resolveRelativeImport(filePath, spec)}${quote}`
    );

  if (rewritten !== original) {
    fs.writeFileSync(filePath, rewritten, 'utf8');
  }
}

function walkAndRewrite(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkAndRewrite(fullPath);
    } else if (entry.isFile() && (fullPath.endsWith('.js') || fullPath.endsWith('.d.ts'))) {
      rewriteFileAliases(fullPath);
    }
  }
}

const distTestsDir = path.join(distDir, 'tests');
if (fs.existsSync(distTestsDir)) {
  fs.rmSync(distTestsDir, { recursive: true, force: true });
}

walkAndRewrite(distDir);
