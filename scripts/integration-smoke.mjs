import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const tmp = mkdtempSync(join(tmpdir(), 'co-logger-integration-'));

try {
  // 1. Verify ESM root + transports + security + all 5 framework adapters
  const esmCore = await import(pathToFileURL(resolve(ROOT, 'dist/esm/index.js')).href);
  const esmBrowser = await import(pathToFileURL(resolve(ROOT, 'dist/esm/browser/index.js')).href);
  const esmAngular = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/angular.js')).href);
  const esmTransports = await import(pathToFileURL(resolve(ROOT, 'dist/esm/transports/index.js')).href);
  const esmNest = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/nestjs.js')).href);
  const esmExpress = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/express.js')).href);
  const esmFastify = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/fastify.js')).href);
  const esmKoa = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/koa.js')).href);
  const esmHono = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/hono.js')).href);
  const esmPino = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/pino.js')).href);
  const esmWinston = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/winston.js')).href);
  const esmOtel = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/otel.js')).href);
  const esmConsola = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/consola.js')).href);
  const esmBunyan = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/bunyan.js')).href);
  const esmLog4js = await import(pathToFileURL(resolve(ROOT, 'dist/esm/adapters/log4js.js')).href);

  const mem = new esmTransports.MemoryTransport();
  const logger = esmCore.createLogger({
    project: 'ci-smoke',
    service: 'integration',
    environment: 'production',
    level: 'trace',
    transports: [mem],
  });
  logger.info('Integration event', { password: 'super-secret-password' });
  assert.equal(mem.records.length, 1);
  assert.equal(mem.records[0].context.password, '[REDACTED]');
  assert.ok(mem.records[0].timestamp instanceof Temporal.Instant);

  assert.equal(typeof esmBrowser.createBrowserLogger, 'function');
  assert.equal(typeof esmAngular.provideCoLogger, 'function');
  assert.equal(typeof esmNest.NestLoggerAdapter, 'function');
  assert.equal(typeof esmNest.createNestLoggerMiddleware, 'function');
  assert.equal(typeof esmExpress.createExpressHttpLoggerMiddleware, 'function');
  assert.equal(typeof esmFastify.registerFastifyLoggerHooks, 'function');
  assert.equal(typeof esmFastify.createFastifyLoggerInstance, 'function');
  assert.equal(typeof esmKoa.createKoaLoggerMiddleware, 'function');
  assert.equal(typeof esmHono.createHonoLoggerMiddleware, 'function');
  assert.equal(typeof esmPino.PinoTransport, 'function');
  assert.equal(typeof esmPino.asPinoLogger, 'function');
  assert.equal(typeof esmWinston.WinstonTransport, 'function');
  assert.equal(typeof esmWinston.asWinstonLogger, 'function');
  assert.equal(typeof esmOtel.OtelTransport, 'function');
  assert.equal(typeof esmOtel.asOtelLogger, 'function');
  assert.equal(typeof esmConsola.ConsolaTransport, 'function');
  assert.equal(typeof esmConsola.asConsolaLogger, 'function');
  assert.equal(typeof esmBunyan.BunyanTransport, 'function');
  assert.equal(typeof esmBunyan.asBunyanLogger, 'function');
  assert.equal(typeof esmLog4js.Log4jsTransport, 'function');
  assert.equal(typeof esmLog4js.asLog4jsLogger, 'function');

  // 2. Verify CJS exports
  const require = createRequire(import.meta.url);
  const cjsCore = require(resolve(ROOT, 'dist/cjs/index.cjs'));
  const cjsNest = require(resolve(ROOT, 'dist/cjs/adapters/nestjs.cjs'));
  assert.equal(typeof cjsCore.createLogger, 'function');
  assert.equal(typeof cjsNest.NestLoggerAdapter, 'function');

  // 3. Verify package.json exports map & npm pack tarball
  const pkg = require(resolve(ROOT, 'package.json'));
  for (const [subpath, target] of Object.entries(pkg.exports)) {
    for (const key of ['types', 'import', 'require']) {
      if (target[key]) {
        assert.ok(existsSync(resolve(ROOT, target[key])), `Missing export ${subpath} (${key}): ${target[key]}`);
      }
    }
  }

  const cacheDir = join(tmp, 'npm-cache');
  const packOut = execSync(`npm pack --pack-destination "${tmp}" --cache "${cacheDir}"`, {
    cwd: ROOT,
    encoding: 'utf8',
  }).trim();
  const tgzName = packOut.split(/\r?\n/).pop();
  assert.ok(tgzName && existsSync(join(tmp, tgzName)), `Packed tarball not found: ${packOut}`);

  console.log(`Integration smoke test passed for @co-company/logger (${tgzName}).`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
