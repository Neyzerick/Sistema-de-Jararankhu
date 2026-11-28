import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../audit/audit.service.js';

const executeFile = promisify(execFile);
const BACKUP_NAME = /^jararankhu-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-[a-f0-9]{8}\.dump$/;

@Injectable()
export class BackupsService {
  private readonly logger = new Logger(BackupsService.name);
  private running = false;
  private lastError: string | null = null;

  constructor(private readonly config: ConfigService, private readonly audit: AuditService) {}

  async getStatus() {
    const directory = this.backupDirectory();
    const wasRunning = this.running;
    const latest = await this.latestBackup(directory);
    return { directory, latest, running: wasRunning || this.running, lastError: this.lastError };
  }

  create(userId: string) {
    if (this.running) throw new ConflictException('Ya hay un respaldo en curso.');
    const directory = this.backupDirectory();
    const env = this.dumpEnvironment();
    this.running = true;
    this.lastError = null;
    void this.writeBackup(directory, env, userId).finally(() => { this.running = false; });
    return { running: true };
  }

  private backupDirectory() {
    const directory = this.config.get<string>('BACKUP_DIRECTORY')?.trim() ||
      join(process.env.LOCALAPPDATA || homedir(), 'Jararankhu', 'Respaldos');
    if (!isAbsolute(directory)) {
      throw new ServiceUnavailableException('BACKUP_DIRECTORY debe ser una ruta absoluta en la computadora del sistema.');
    }
    return directory;
  }

  private dumpEnvironment(): NodeJS.ProcessEnv {
    try {
      const url = new URL(this.config.getOrThrow<string>('DATABASE_URL'));
      if (!['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) throw new Error();
      return {
        ...process.env,
        PGHOST: url.hostname.replace(/^\[|\]$/g, ''),
        PGHOSTADDR: undefined,
        PGPORT: url.port || '5432',
        PGUSER: decodeURIComponent(url.username),
        PGPASSWORD: decodeURIComponent(url.password),
        PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
        PGSERVICE: undefined,
        PGSSLMODE: url.searchParams.get('sslmode') ?? undefined,
        PGSSLROOTCERT: url.searchParams.get('sslrootcert') ?? undefined,
        PGSSLCERT: url.searchParams.get('sslcert') ?? undefined,
        PGSSLKEY: url.searchParams.get('sslkey') ?? undefined,
        PGCONNECT_TIMEOUT: '10',
      };
    } catch {
      throw new ServiceUnavailableException('Configura la conexión de PostgreSQL del backend para crear respaldos.');
    }
  }

  private async latestBackup(directory: string) {
    try {
      const entries = await readdir(directory, { withFileTypes: true });
      const names = entries.filter((entry) => entry.isFile() && BACKUP_NAME.test(entry.name)).map((entry) => entry.name);
      for (const filename of names.sort().reverse()) {
        const info = await lstat(join(directory, filename)).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error;
          return null;
        });
        if (info?.isFile() && info.size > 0) {
          return { filename, bytes: info.size, createdAt: info.mtime.toISOString() };
        }
      }
      return null;
    } catch (cause) {
      if ((cause as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw new ServiceUnavailableException('No se pudo leer la carpeta de respaldos. Revisa los permisos del backend.');
    }
  }

  private async writeBackup(directory: string, env: NodeJS.ProcessEnv, userId: string) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `jararankhu-${timestamp}-${randomUUID().slice(0, 8)}.dump`;
    const partialPath = join(directory, `${filename}.part`);
    let partialCreated = false;
    try {
      await mkdir(directory, { recursive: true, mode: 0o700 });
      const partialFile = await open(partialPath, 'wx', 0o600);
      partialCreated = true;
      await partialFile.close();
      const executable = this.config.get<string>('PG_DUMP_PATH')?.trim() || 'pg_dump';
      await executeFile(executable, ['--format=custom', '--no-password', '--file', partialPath], {
        env, windowsHide: true, timeout: 15 * 60 * 1000,
      });
      const { size } = await lstat(partialPath);
      if (size === 0) throw new Error('EMPTY_BACKUP');
      await rename(partialPath, join(directory, filename));
      partialCreated = false;
      await this.audit.log({ action: 'DATABASE_BACKUP_CREATED', entity: 'DatabaseBackup', userId, details: { filename, bytes: size } });
    } catch (cause) {
      const error = cause as NodeJS.ErrnoException & { killed?: boolean };
      this.lastError = error.code === 'ENOENT' && partialCreated
        ? 'No se encontró pg_dump. Configura su ruta con PG_DUMP_PATH en el backend.'
        : error.killed
          ? 'El respaldo superó el tiempo disponible. Inténtalo de nuevo.'
          : 'No se pudo crear el respaldo. Revisa PostgreSQL, el espacio libre y los permisos de la carpeta.';
      this.logger.warn(this.lastError);
      await this.audit.log({ action: 'DATABASE_BACKUP_FAILED', entity: 'DatabaseBackup', userId, details: { message: this.lastError } });
    } finally {
      if (partialCreated) {
        await rm(partialPath, { force: true }).catch(() => this.logger.warn('No se pudo retirar el archivo de respaldo incompleto.'));
      }
    }
  }
}
