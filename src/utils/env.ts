import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envFile = resolve(__dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
  return value;
}

export const env = {
  baseUrl: process.env.BASE_URL || 'https://dmoneyportal.roadtocareer.net',
  admin: {
    email: process.env.ADMIN_EMAIL || 'admin@dmoney.com',
    password: process.env.ADMIN_PASSWORD || '1234',
  },
  system: {
    email: process.env.SYSTEM_EMAIL || 'system@dmoney.com',
    password: process.env.SYSTEM_PASSWORD || '1234',
  },
  mailMode: process.env.MAIL_MODE === 'gmail' ? 'gmail' : 'manual',
  // Getters, so that listing tests works before .env exists.
  get gmailAddress() {
    return required('GMAIL_ADDRESS');
  },
  get customerPhone() {
    return required('CUSTOMER_PHONE');
  },
  get gmailApi() {
    return {
      clientId: required('GMAIL_CLIENT_ID'),
      clientSecret: required('GMAIL_CLIENT_SECRET'),
      refreshToken: required('GMAIL_REFRESH_TOKEN'),
    };
  },
};
