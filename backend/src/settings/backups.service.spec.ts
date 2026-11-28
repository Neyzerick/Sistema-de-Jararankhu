import { ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditService } from '../audit/audit.service.js';
import { BackupsService } from './backups.service.js';

const executeDump = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', () => ({ execFile: executeDump }));

type DumpCallback = (error: NodeJS.ErrnoException | null) => void;

describe('Respaldos de PostgreSQL', () => {
  let directory: string;
  let config: ConfigService;
  let backups: BackupsService;
  const audit = { log: vi.fn() };

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'jararankhu-test-backups-'));
    config = new ConfigService({
      BACKUP_DIRECTORY: directory,
      PG_DUMP_PATH: 'pg_dump-prueba',
      DATABASE_URL: 'postgresql://usuario:clave%20prueba@localhost:5432/jararankhu_prueba?schema=public',
    });
    executeDump.mockReset();
    audit.log.mockReset();
    backups = new BackupsService(config, audit as unknown as AuditService);
  });

  afterEach(async () => {
    await vi.waitFor(async () => expect((await backups.getStatus()).running).toBe(false));
    await rm(directory, { recursive: true, force: true });
  });

  it('rechaza un respaldo simultáneo y muestra el archivo completo incluso después de reiniciar el servicio', async () => {
    let complete: (() => Promise<void>) | undefined;
    executeDump.mockImplementation((_program, argv: string[], _options, callback: DumpCallback) => {
      complete = async () => {
        await writeFile(argv[3], 'PGDMP');
        callback(null);
      };
    });

    expect(backups.create('admin-1')).toEqual({ running: true });
    expect(() => backups.create('admin-2')).toThrow(ConflictException);
    await vi.waitFor(() => expect(executeDump).toHaveBeenCalledOnce());
    expect((await backups.getStatus()).latest).toBeNull();
    const [program, args, options] = executeDump.mock.calls[0];
    expect(program).toBe('pg_dump-prueba');
    expect(args).toEqual(['--format=custom', '--no-password', '--file', expect.stringMatching(/\.dump\.part$/)]);
    expect(options.env).toMatchObject({ PGDATABASE: 'jararankhu_prueba', PGPASSWORD: 'clave prueba' });
    await complete!();

    await vi.waitFor(async () => expect((await backups.getStatus()).running).toBe(false));
    const restarted = new BackupsService(config, audit as unknown as AuditService);
    const { latest } = await restarted.getStatus();
    expect(latest).toMatchObject({ filename: expect.stringMatching(/\.dump$/), bytes: 5 });
    expect(await readdir(directory)).toEqual([latest?.filename]);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'DATABASE_BACKUP_CREATED', userId: 'admin-1' }));
  });

  it('elimina un archivo incompleto y comunica el fallo sin exponer las credenciales', async () => {
    executeDump.mockImplementation((_program, _args, _options, callback: DumpCallback) => {
      callback(Object.assign(new Error('Secreto de prueba'), { code: 'ENOENT' }));
    });
    backups.create('admin-1');
    await vi.waitFor(async () => expect((await backups.getStatus()).running).toBe(false));

    const status = await backups.getStatus();
    expect(status.latest).toBeNull();
    expect(status.lastError).toContain('PG_DUMP_PATH');
    expect(JSON.stringify(status)).not.toContain('Secreto de prueba');
    expect(await readdir(directory)).toEqual([]);
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'DATABASE_BACKUP_FAILED', userId: 'admin-1' }));
  });
});
