/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'AUDIT';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: LogLevel;
  source: string;
  message: string;
  data?: Record<string, unknown>;
}

type LogListener = (entry: LogEntry) => void;

class Logger {
  private buffer: LogEntry[] = [];
  private maxBufferSize = 200;
  private listeners: Set<LogListener> = new Set();

  private sanitize(data?: Record<string, unknown>): Record<string, unknown> | undefined {
    if (!data) return undefined;
    const sanitized: Record<string, unknown> = {};
    const sensitiveKeys = ['password', 'token', 'secret', 'apikey', 'credential', 'authheader'];

    for (const [key, value] of Object.entries(data)) {
      if (sensitiveKeys.some((s) => key.toLowerCase().includes(s))) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'object' && value !== null) {
        sanitized[key] = Array.isArray(value) ? value : this.sanitize(value as Record<string, unknown>);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized;
  }

  private record(level: LogLevel, source: string, message: string, data?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      source,
      message,
      data: this.sanitize(data),
    };

    this.buffer.push(entry);
    if (this.buffer.length > this.maxBufferSize) {
      this.buffer.shift();
    }

    // Console output with appropriate method
    const prefix = `[CMRIT-Care][${entry.level}][${entry.source}]`;
    if (level === 'ERROR') {
      console.error(prefix, message, entry.data ?? '');
    } else if (level === 'WARN') {
      console.warn(prefix, message, entry.data ?? '');
    } else {
      console.log(prefix, message, entry.data ?? '');
    }

    this.listeners.forEach((listener) => {
      try {
        listener(entry);
      } catch (err) {
        console.error('Logger listener error', err);
      }
    });

    return entry;
  }

  public debug(source: string, message: string, data?: Record<string, unknown>) {
    return this.record('DEBUG', source, message, data);
  }

  public info(source: string, message: string, data?: Record<string, unknown>) {
    return this.record('INFO', source, message, data);
  }

  public warn(source: string, message: string, data?: Record<string, unknown>) {
    return this.record('WARN', source, message, data);
  }

  public error(source: string, message: string, data?: Record<string, unknown>) {
    return this.record('ERROR', source, message, data);
  }

  public audit(source: string, message: string, data?: Record<string, unknown>) {
    return this.record('AUDIT', source, message, data);
  }

  public getRecentLogs(): LogEntry[] {
    return [...this.buffer];
  }

  public subscribe(listener: LogListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public clear() {
    this.buffer = [];
  }
}

export const appLogger = new Logger();
