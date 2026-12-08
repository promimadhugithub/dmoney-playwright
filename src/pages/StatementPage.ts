import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import type { Table } from '../utils/csv';
import { parseAmount } from '../utils/ui';

export const STATEMENT_COLUMNS = [
  'Transaction ID',
  'Sender Account',
  'Receiver Account',
  'Type',
  'Debit',
  'Credit',
  'Balance',
  'Date',
];

export interface StatementRow {
  trnxId: string;
  from: string;
  to: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export class StatementPage extends BasePage {
  get headerCells() {
    return this.page.locator('table thead th');
  }

  get bodyRows() {
    return this.page.locator('table tbody tr');
  }

  async goto(): Promise<void> {
    await this.page.goto('/agent/self-statement');
    await expect(this.page.getByText(/transaction history/i).first()).toBeVisible();
    await expect(this.headerCells.first()).toBeVisible();
    await this.page.waitForLoadState('networkidle');
  }

  /** All data rows, following a "Next" button if the table is paged. */
  async readTable(): Promise<Table> {
    const headers = (await this.headerCells.allTextContents()).map((h) => h.trim());
    const rows: string[][] = [];
    const next = this.page.getByRole('button', { name: /next/i });

    for (;;) {
      // Read every cell in one round trip: the SYSTEM statement can be very long.
      const pageRows = await this.bodyRows.evaluateAll((trs) =>
        trs.map((tr) => Array.from(tr.querySelectorAll('td'), (td) => (td.textContent ?? '').trim())),
      );
      // A "no transactions" placeholder row spans the table with a single cell.
      rows.push(...pageRows.filter((cells) => cells.length === headers.length));
      if (!(await next.isVisible()) || !(await next.isEnabled())) break;
      await next.click();
      await this.page.waitForLoadState('networkidle');
    }
    return { headers, rows };
  }

  /** Waits for rows to appear, then returns them by column name. */
  async entries(): Promise<StatementRow[]> {
    await expect.poll(async () => (await this.readTable()).rows.length).toBeGreaterThan(0);
    const { headers, rows } = await this.readTable();
    const index = (...names: string[]) => {
      const i = headers.findIndex((h) => names.some((n) => h.toLowerCase().includes(n.toLowerCase())));
      if (i < 0) throw new Error(`Column "${names.join(' / ')}" not found in: ${headers.join(', ')}`);
      return i;
    };
    return rows.map((r) => ({
      trnxId: r[index('Transaction ID')],
      from: r[index('Sender', 'From')],
      to: r[index('Receiver', 'To Account')],
      description: r[index('Type', 'Description')],
      debit: parseAmount(r[index('Debit')]),
      credit: parseAmount(r[index('Credit')]),
      balance: parseAmount(r[index('Balance')]),
    }));
  }

  async filterByDates(from: string, to: string): Promise<void> {
    const dates = this.page.locator('input[type="date"]');
    await dates.first().fill(from);
    await dates.last().fill(to);
    await this.page.waitForLoadState('networkidle');
  }
}
