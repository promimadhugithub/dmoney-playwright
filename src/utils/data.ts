import { env } from './env';

export interface Agent {
  name: string;
  email: string;
  password: string;
  phone: string;
  nid: string;
}

export const amounts = {
  systemDeposit: 2000,
  customerDeposit: 500,
  belowMinimum: 5,
  /** The agent earns 2.5% commission on a customer deposit. */
  commissionRate: 0.025,
};

/** An 11-digit number that no account uses. */
export const UNKNOWN_ACCOUNT = '01000000000';

export function newAgent(): Agent {
  const stamp = Date.now().toString();
  const localPart = env.gmailAddress.split('@')[0];
  return {
    name: `Auto Agent ${stamp.slice(-5)}`,
    email: `${localPart}+agent${stamp.slice(-8)}@gmail.com`,
    password: `Pass@${stamp.slice(-4)}`,
    phone: `017${stamp.slice(-8)}`,
    nid: stamp.slice(-10),
  };
}

export function newPassword(): string {
  return `New@${Date.now().toString().slice(-4)}x`;
}
