/**
 * DMoney Agent journey. Tests run top to bottom with one worker.
 * @smoke    = positive cases (they form a complete journey on their own)
 * @negative = negative cases (they never change data that a positive case relies on)
 * TCnn matches the required coverage item nn.
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test, expect } from '../src/fixtures/test';
import { STATEMENT_COLUMNS } from '../src/pages/StatementPage';
import { expectAccepted, expectRejected, isAccepted } from '../src/utils/api';
import { saveStatement, statementFileName, toCsv } from '../src/utils/csv';
import { amounts, newAgent, newPassword, UNKNOWN_ACCOUNT } from '../src/utils/data';
import { env } from '../src/utils/env';
import { extractResetLink, readNewMail, seenMail } from '../src/utils/mail';
import { state } from '../src/utils/state';
import { waitForOpenedLink, watch } from '../src/utils/ui';

const smoke = { tag: '@smoke' };
const negative = { tag: '@negative' };

const commission = amounts.customerDeposit * amounts.commissionRate;
const finalBalance = amounts.systemDeposit - amounts.customerDeposit + commission;

// ---------------------------------------------------------------- Registration and activation

test('TC01 Agent registration is successful', smoke, async ({ app }) => {
  const agent = newAgent();
  await app.home.goto();
  await app.home.openSignUp();

  const result = await app.register.register(agent);

  expectAccepted(result);
  await expect(app.register.successMessage).toBeVisible();
  state.save({ agent });
});

test('TC01-N Registration with a non-Gmail address is rejected', negative, async ({ app }) => {
  const user = newAgent();
  await app.page.goto('/register');

  const result = await app.register.register({ ...user, email: user.email.replace('gmail.com', 'yahoo.com') });

  expect(isAccepted(result)).toBe(false);
  await app.page.waitForTimeout(4000); // a successful sign-up redirects after 3 seconds
  await expect(app.page).toHaveURL(/\/register/);
  await expect(app.register.successMessage).toBeHidden();
});

test('TC03-N Admin login with a wrong password fails', negative, async ({ app }) => {
  await app.session.signOut();

  const result = await app.login.submit(env.admin.email, 'wrong-password');

  expect(isAccepted(result)).toBe(false);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC03 Admin login is successful', smoke, async ({ app }) => {
  await app.session.loginAs('admin');

  await expect(app.login.loggedInMarker).toBeVisible();
});

test('TC04 New Agent appears in the Admin user list', smoke, async ({ app }) => {
  const agent = state.get('agent');
  await app.session.loginAs('admin');

  await app.adminUsers.searchByEmail(agent.email);

  await expect(app.adminUsers.rowFor(agent.email)).toHaveCount(1);
});

test('TC04-N Searching an unregistered email returns no user', negative, async ({ app }) => {
  await app.session.loginAs('admin');

  await app.adminUsers.searchByEmail(`nobody.${Date.now()}@gmail.com`);

  await expect(app.adminUsers.userRows).toHaveCount(0);
});

test('TC02 New Agent is initially inactive (Pending)', smoke, async ({ app }) => {
  await app.session.loginAs('admin');
  await app.adminUsers.openUser(state.get('agent').email);

  expect(await app.userDetail.readStatus()).toBe('pending');
});

test('TC02-N A pending Agent cannot receive money', negative, async ({ app }) => {
  await app.session.loginAs('system');

  const result = await app.cashIn.cashIn(state.get('agent').phone, amounts.systemDeposit);

  await expectRejected(app.page, result);
});

test('TC05-N A signed-out visitor cannot open the Admin user list', negative, async ({ app }) => {
  await app.session.signOut();

  await app.page.goto('/admin/users');

  await expect(app.page).toHaveURL(/\/login/);
  await expect(app.adminUsers.userRows).toHaveCount(0);
});

test('TC05 Admin can activate the Agent', smoke, async ({ app }) => {
  await app.session.loginAs('admin');
  await app.adminUsers.openUser(state.get('agent').email);

  expectAccepted(await app.userDetail.saveStatus('active'));
});

test('TC06 Agent remains active after page reload', smoke, async ({ app }) => {
  await app.session.loginAs('admin');
  await app.adminUsers.openUser(state.get('agent').email);

  await app.page.reload();

  expect(await app.userDetail.readStatus()).toBe('active');
});

test('TC06-N An unsaved status change is discarded on reload', negative, async ({ app }) => {
  await app.session.loginAs('admin');
  await app.adminUsers.openUser(state.get('agent').email);

  await app.userDetail.startEdit();
  await app.userDetail.choose('suspended');
  await app.page.reload();

  expect(await app.userDetail.readStatus()).toBe('active');
});

// ---------------------------------------------------------------- System funds the Agent

test('TC07-N System login with a wrong password fails', negative, async ({ app }) => {
  await app.session.signOut();

  const result = await app.login.submit(env.system.email, 'wrong-password');

  expect(isAccepted(result)).toBe(false);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC07 System login is successful', smoke, async ({ app }) => {
  await app.session.loginAs('system');

  await expect(app.login.loggedInMarker).toBeVisible();
});

test('TC08-N System deposit to an account that does not exist is rejected', negative, async ({ app }) => {
  await app.session.loginAs('system');

  const result = await app.cashIn.cashIn(UNKNOWN_ACCOUNT, amounts.systemDeposit);

  await expectRejected(app.page, result);
});

test('TC08 System can deposit 2000 Tk to the Agent', smoke, async ({ app }) => {
  await app.session.loginAs('system');

  const result = await app.cashIn.cashIn(state.get('agent').phone, amounts.systemDeposit);

  expectAccepted(result);
});

test('TC09 System deposit creates the correct transaction record', smoke, async ({ app }) => {
  const { phone } = state.get('agent');
  await app.session.loginAs('admin');
  await app.adminTransactions.lookup(phone);

  const record = (await app.adminTransactions.entries()).find((r) => r.from === 'SYSTEM' && r.to === phone);

  expect(record, 'a SYSTEM to Agent record').toBeDefined();
  expect(record?.description).toMatch(/system/i);
  expect(Math.max(record!.debit, record!.credit)).toBe(amounts.systemDeposit);
  state.save({ systemTrnxId: record!.trnxId });
});

test('TC09-N Rejected deposits leave no transaction record', negative, async ({ app }) => {
  const { phone } = state.get('agent');
  await app.session.loginAs('admin');
  await app.adminTransactions.lookup(phone);

  const rows = await app.adminTransactions.entries();

  // Only the successful 2000 Tk deposit: nothing from TC02-N or TC08-N.
  expect(new Set(rows.map((r) => r.trnxId))).toEqual(new Set([state.get('systemTrnxId')]));
});

// ---------------------------------------------------------------- Agent transactions

test('TC10-N Agent login with a wrong OTP fails', negative, async ({ app }) => {
  const agent = state.get('agent');
  await app.session.signOut();

  const first = await app.login.submit(agent.email, agent.password);
  expectAccepted(first);
  expect(first.body.otpRequired).toBe(true);
  const result = await app.login.submitOtp('0000');

  expect(isAccepted(result)).toBe(false);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC10 Agent can log in after activation', smoke, async ({ app }) => {
  await app.session.loginAs('agent');

  await expect(app.login.loggedInMarker).toBeVisible();
});

test('TC11 Agent balance is exactly 2000 Tk', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.profile.goto();

  await expect.poll(() => app.profile.balance()).toBe(amounts.systemDeposit);
});

test('TC11-N Agent cannot send more than the available balance', negative, async ({ app }) => {
  await app.session.loginAs('agent');

  const result = await app.cashIn.cashIn(env.customerPhone, amounts.systemDeposit + 1);

  await expectRejected(app.page, result);
});

test('TC12-N Deposit to an account that does not exist is rejected', negative, async ({ app }) => {
  await app.session.loginAs('agent');

  const result = await app.cashIn.cashIn(UNKNOWN_ACCOUNT, amounts.customerDeposit);

  await expectRejected(app.page, result);
});

test('TC12 Agent can deposit 500 Tk to an existing Customer', smoke, async ({ app }) => {
  await app.session.loginAs('agent');

  const result = await app.cashIn.cashIn(env.customerPhone, amounts.customerDeposit);

  expectAccepted(result);
});

test('TC13 Agent balance is updated correctly (2000 - 500 + 2.5% commission)', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.profile.goto();

  await expect.poll(() => app.profile.balance()).toBe(finalBalance);
});

test('TC13-N A rejected transaction does not change the balance', negative, async ({ app }) => {
  await app.session.loginAs('agent');
  const result = await app.cashIn.cashIn(env.customerPhone, amounts.systemDeposit + 1);
  await expectRejected(app.page, result);

  await app.profile.goto();

  await expect.poll(() => app.profile.balance()).toBe(finalBalance);
});

test('TC14 Customer deposit appears in the Agent Self Statement', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.statement.goto();

  const rows = await app.statement.entries();
  const record = rows.find(
    (r) => r.to === env.customerPhone && Math.max(r.debit, r.credit) === amounts.customerDeposit,
  );

  expect(record, 'a record for the 500 Tk Customer deposit').toBeDefined();
  state.save({ agentTrnxId: record!.trnxId });
});

test('TC14-N Rejected deposits do not appear in the Self Statement', negative, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.statement.goto();

  const rows = await app.statement.entries();

  expect(rows.filter((r) => r.to === UNKNOWN_ACCOUNT)).toHaveLength(0);
  expect(rows.filter((r) => r.debit === amounts.systemDeposit + 1)).toHaveLength(0);
});

test('TC15 Agent logout works', smoke, async ({ app }) => {
  await app.session.loginAs('agent');

  await app.login.logout();

  await expect(app.login.password).toBeVisible();
  app.session.forget();
});

test('TC15-N A signed-out Agent cannot open the Self Statement', negative, async ({ app }) => {
  await app.session.signOut();

  await app.page.goto('/agent/self-statement');

  await expect(app.page).toHaveURL(/\/login/);
});

// ---------------------------------------------------------------- Password reset

test('TC16 Agent password reset works', smoke, async ({ app }) => {
  test.setTimeout(900_000); // the reset link is copied by hand from Gmail
  const agent = state.get('agent');
  const password = newPassword();
  await app.session.signOut();
  await expect(app.login.loggedInMarker).toBeHidden();
  await app.login.forgotPasswordLink.click();

  const seen = await seenMail(agent.email);
  expectAccepted(await app.passwordReset.requestLink(agent.email));

  const keys = await app.page.evaluate(() => Object.keys(localStorage).join(',')).catch(() => '?');
  watch(`after sending the link: url=${app.page.url()} localStorage=[${keys}]`);

  let link: string;
  if (env.mailMode === 'gmail') {
    link = await readNewMail(agent.email, seen, extractResetLink);
  } else {
    console.log(`\n>>> Copy the reset link sent to ${agent.email}, then run in the OTHER terminal:  Get-Clipboard | Set-Content output\\reset-link.txt\n`);
    link = await waitForOpenedLink(
      app.page,
      /reset-password.*token=/i,
      'ACTION NEEDED: 1) Gmail > newest reset email > right-click its button > Copy link address.  2) In VS Code open the OTHER terminal tab and run:  Get-Clipboard | Set-Content output\\reset-link.txt',
      600_000,
    );
  }
  // Open the link in a clean browser, so an old sign-in cannot redirect the reset page away.
  await app.session.signOut();
  await app.page.goto(link);
  await expect(app.page).toHaveURL(/reset-password/);
  await expect(app.passwordReset.passwordInputs.first()).toBeVisible();
  const resetLink = app.page.url();

  expectAccepted(await app.passwordReset.setPassword(password));
  state.save({ newPassword: password, resetLink });
});

test('TC17 Login with the old password fails', negative, async ({ app }) => {
  const agent = state.get('agent');
  state.get('newPassword'); // only meaningful after a successful reset
  await app.session.signOut();

  const result = await app.login.submit(agent.email, agent.password);

  expect(isAccepted(result)).toBe(false);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC16-N A used reset link cannot be used again', negative, async ({ app }) => {
  await app.session.signOut();
  await app.page.goto(state.get('resetLink'));

  const rejected = app.page.getByText(/invalid or expired/i).first();
  await expect(app.passwordReset.passwordInputs.first().or(rejected).first()).toBeVisible();

  // The portal answers HTTP 204 even for a dead link, so the visible error message is the proof.
  if (!(await rejected.isVisible())) await app.passwordReset.setPassword(newPassword());

  await expect(rejected).toBeVisible();
});

test('TC18-N The new password is case sensitive', negative, async ({ app }) => {
  const wrongCase = state.get('newPassword').toUpperCase();
  await app.session.signOut();

  const result = await app.login.submit(state.get('agent').email, wrongCase);

  expect(isAccepted(result)).toBe(false);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC18 Login with the new password succeeds', smoke, async ({ app }) => {
  state.get('newPassword');

  await app.session.loginAs('agent');

  await expect(app.login.loggedInMarker).toBeVisible();
});

// ---------------------------------------------------------------- Self Statement and CSV

test('TC19 Self Statement contains the expected transaction data', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.statement.goto();

  const rows = await app.statement.entries();
  const { headers } = await app.statement.readTable();

  expect(headers).toEqual(STATEMENT_COLUMNS);
  const system = rows.find((r) => r.trnxId === state.get('systemTrnxId'));
  const customer = rows.find((r) => r.trnxId === state.get('agentTrnxId'));
  expect(system, 'the System deposit').toBeDefined();
  expect(Math.max(system!.debit, system!.credit)).toBe(amounts.systemDeposit);
  expect(customer, 'the Customer deposit').toBeDefined();
  expect(Math.max(customer!.debit, customer!.credit)).toBe(amounts.customerDeposit);
  expect(rows.map((r) => r.balance)).toContain(finalBalance);
});

test('TC19-N A past date range shows no transactions', negative, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.statement.goto();

  await app.statement.filterByDates('2000-01-01', '2000-01-02');

  await expect.poll(async () => (await app.statement.readTable()).rows.length).toBe(0);
});

test('TC20 Self Statement is saved to the dated CSV file', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.statement.goto();
  await app.statement.entries(); // waits until the rows are shown
  const table = await app.statement.readTable();

  const path = saveStatement(table);

  expect(basename(path)).toBe(statementFileName());
  expect(readFileSync(path, 'utf8')).toBe(toCsv(table));
  expect(readFileSync(path, 'utf8')).toContain(state.get('agentTrnxId'));
  await test.info().attach(basename(path), { path, contentType: 'text/csv' });
});

test('TC20-N An empty statement is not exported', negative, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'statement-'));

  expect(() => saveStatement({ headers: STATEMENT_COLUMNS, rows: [] }, dir)).toThrow(/empty/i);

  expect(existsSync(join(dir, statementFileName()))).toBe(false);
  expect(readdirSync(dir)).toHaveLength(0);
});
