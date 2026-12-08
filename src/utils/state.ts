import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Agent } from './data';

/** Facts that later tests need from earlier ones. Kept on disk so they survive a worker restart. */
export interface RunState {
  agent?: Agent;
  newPassword?: string;
  resetLink?: string;
  systemTrnxId?: string;
  agentTrnxId?: string;
  /** Title of the first positive test that failed. Later tests are skipped, so no useless OTP prompts. */
  brokenAt?: string;
}

const file = resolve(__dirname, '../../.state/run.json');

function read(): RunState {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as RunState) : {};
}

export const state = {
  save(patch: RunState): void {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ ...read(), ...patch }, null, 2));
  },

  get<K extends keyof RunState>(key: K): NonNullable<RunState[K]> {
    const value = read()[key];
    if (value === undefined) {
      throw new Error(`"${key}" is not available: the earlier test that creates it did not pass.`);
    }
    return value as NonNullable<RunState[K]>;
  },

  has(key: keyof RunState): boolean {
    return read()[key] !== undefined;
  },

  clear(): void {
    rmSync(file, { force: true });
  },
};
