import { expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { submitAndCapture } from '../utils/api';
import type { Table } from '../utils/csv';
import { parseAmount } from '../utils/ui';

export const STATEMENT_COLUMNS = [
  'Transaction ID',
  'From Account',
  'To Account',
  'Description',
  'Debit',
  'Credit',
  'Running Balance',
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
    await submitAndCapture(
      this.page,
      /\/transaction\/statement\//,
      () => this.page.goto('/agent/self-statement'),
      { methods: ['GET'] },
    );
    await expect(this.headerCells.first()).toBeVisible();
  }

  /** All data rows, following a "Next" button if the table is paged. */
  async readTable(): Promise<Table> {
    const headers = (await this.headerCells.allTextContents()).map((h) => h.trim());
    const rows: string[][] = [];
    const next = this.page.getByRole('button', { name: /^\s*next/i });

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
    const index = (name: string) => {
      const i = headers.findIndex((h) => h.toLowerCase().includes(name.toLowerCase()));
      if (i < 0) throw new Error(`Column "${name}" not found in: ${headers.join(', ')}`);
      return i;
    };
    return rows.map((r) => ({
      trnxId: r[index('Transaction ID')],
      from: r[index('From')],
      to: r[index('To Account')],
      description: r[index('Description')],
      debit: parseAmount(r[index('Debit')]),
      credit: parseAmount(r[index('Credit')]),
      balance: parseAmount(r[index('Running Balance')]),
    }));
  }

  async filterByDates(from: string, to: string): Promise<void> {
    const dates = this.page.locator('input[type="date"]');
    await dates.first().fill(from);
    await dates.last().fill(to);
    const apply = this.page.getByRole('button', { name: /search|filter|apply|show/i }).first();
    if (await apply.isVisible()) await apply.click();
    await this.page.waitForLoadState('networkidle');
  }
}
