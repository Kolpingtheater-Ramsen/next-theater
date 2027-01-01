import { createHash, randomUUID } from 'node:crypto'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { unstable_dev, unstable_readConfig } from 'wrangler'

// Use the packaged application, with fresh local state and no delivery credentials.
// Only copy the runtime options. No production bindings, triggers or routes are inherited.
const root = mkdtempSync(join(tmpdir(), 'theater-worker-test-'))
const config = join(root, 'wrangler.json')
const state = join(root, 'state')
const app = resolve('.open-next/worker.js')
const admin = randomUUID()
const name = 'theater-integration'
let server
try {
  const { compatibility_date, compatibility_flags, vars } = unstable_readConfig({ config: 'wrangler.toml' })
  const runtime = {
    name, main: app, compatibility_date, compatibility_flags,
    assets: { directory: resolve('.open-next/assets'), binding: 'ASSETS' },
    services: [{ binding: 'WORKER_SELF_REFERENCE', service: name }],
    d1_databases: [{ binding: 'DB', database_name: name, database_id: randomUUID() }],
    workers_dev: false, preview_urls: false,
  }
  writeFileSync(config, JSON.stringify(runtime), { mode: 0o600 })
  const sql = join(root, 'schema.sql')
  writeFileSync(sql, readdirSync('migrations').filter(f => f.endsWith('.sql')).sort()
    .map(f => readFileSync(join('migrations', f), 'utf8')).join('\n'))

  execFileSync(process.execPath, [resolve('node_modules/wrangler/bin/wrangler.js'),
    'd1', 'execute', 'DB', '--config', config, '--file', sql, '--local', '--persist-to', state], { cwd: root })
  // Run the deployed switch setting first, then exercise the entire booking
  // lifecycle on the same isolated D1 with the counter explicitly open.
  for (const [enabled, files] of [
    [vars?.TICKETING_ENABLED, ['tests/ticket-closed.integration.mjs']],
    ['true', ['tests/ticket-flow.integration.mjs', 'tests/worker.integration.mjs']],
  ]) {
    writeFileSync(config, JSON.stringify({
      ...runtime,
      vars: {
        TICKETING_ENABLED: enabled,
        ADMIN_PASSWORD_HASH: createHash('sha256').update(admin).digest('hex'),
      },
    }))
    server = await unstable_dev(app, {
      config, ip: '127.0.0.1', port: 0, inspectorPort: 0, local: true, persistTo: state,
      logLevel: 'error', experimental: { disableExperimentalWarning: true, watch: false, showInteractiveDevSession: false },
    })
    const test = spawn(process.execPath, ['--test', ...files], {
      env: { ...process.env, TICKET_TEST_URL: 'http://127.0.0.1:' + server.port, TICKET_TEST_ADMIN_PASSWORD: admin },
      stdio: 'inherit',
    })
    const [code] = await once(test, 'exit')
    if (code !== 0) {
      process.exitCode = code ?? 1
      break
    }
    await server.stop()
    server = undefined
  }
} finally {
  await server?.stop()
  rmSync(root, { recursive: true })
}
