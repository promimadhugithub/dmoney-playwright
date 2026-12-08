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

  expect(result?.status).toBe(401);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC03 Admin login is successful', smoke, async ({ app }) => {
  await app.session.loginAs('admin');

  await expect(app.login.logoutButton).toBeVisible();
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

  expect(result?.status).toBe(401);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC07 System login is successful', smoke, async ({ app }) => {
  await app.session.loginAs('system');

  await expect(app.login.logoutButton).toBeVisible();
});

test('TC08-N System deposit below the minimum amount is rejected', negative, async ({ app }) => {
  await app.session.loginAs('system');

  const result = await app.cashIn.cashIn(state.get('agent').phone, amounts.belowMinimum);

  await expectRejected(app.page, result);
});

test('TC08 System can deposit 2000 Tk to the Agent', smoke, async ({ app }) => {
  await app.session.loginAs('system');

  const result = await app.cashIn.cashIn(state.get('agent').phone, amounts.systemDeposit);

  expectAccepted(result);
  expect(result.body.message).toMatch(/successful/i);
  expect(result.body.trnxId).toBeTruthy();
  state.save({ systemTrnxId: result.body.trnxId });
});

test('TC09 System deposit creates the correct transaction record', smoke, async ({ app }) => {
  const { phone } = state.get('agent');
  const trnxId = state.get('systemTrnxId');
  await app.session.loginAs('system');
  await app.statement.goto();

  const records = (await app.statement.entries()).filter((r) => r.trnxId === trnxId);

  expect(records).toContainEqual(expect.objectContaining({ to: phone, debit: amounts.systemDeposit }));
});

test('TC09-N Rejected deposits leave no transaction record', negative, async ({ app }) => {
  const { phone } = state.get('agent');
  await app.session.loginAs('system');
  await app.statement.goto();

  const forAgent = (await app.statement.entries()).filter((r) => r.to === phone || r.from === phone);

  // Only the successful 2000 Tk deposit: nothing from TC02-N or TC08-N.
  expect(new Set(forAgent.map((r) => r.trnxId))).toEqual(new Set([state.get('systemTrnxId')]));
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

  await expect(app.login.logoutButton).toBeVisible();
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
  expect(result.body.message).toMatch(/successful/i);
  expect(result.body.commission).toBe(commission);
  expect(result.body.trnxId).toBeTruthy();
  state.save({ agentTrnxId: result.body.trnxId });
});

test('TC13 Agent balance is updated correctly (2000 - 500 + 2.5% commission)', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.profile.goto();

  await expect.poll(() => app.profile.balance()).toBe(finalBalance);
});

test('TC13-N A rejected transaction does not change the balance', negative, async ({ app }) => {
  await app.session.loginAs('agent');
  const result = await app.cashIn.cashIn(env.customerPhone, amounts.belowMinimum);
  await expectRejected(app.page, result);

  await app.profile.goto();

  await expect.poll(() => app.profile.balance()).toBe(finalBalance);
});

test('TC14 Customer deposit appears in the Agent Self Statement', smoke, async ({ app }) => {
  const trnxId = state.get('agentTrnxId');
  await app.session.loginAs('agent');
  await app.statement.goto();

  const records = (await app.statement.entries()).filter((r) => r.trnxId === trnxId);

  expect(records).toContainEqual(
    expect.objectContaining({ to: env.customerPhone, debit: amounts.customerDeposit }),
  );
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

  await app.login.logoutButton.click();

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
  const agent = state.get('agent');
  const password = newPassword();
  await app.session.signOut();
  await app.login.forgotPasswordLink.click();

  const seen = await seenMail(agent.email);
  expectAccepted(await app.passwordReset.requestLink(agent.email));

  if (env.mailMode === 'gmail') {
    await app.page.goto(await readNewMail(agent.email, seen, extractResetLink));
  } else {
    console.log(`\n>>> Copy the reset link sent to ${agent.email} into the browser address bar.\n`);
    await app.page.waitForURL(/reset.*(token|[?=/][\w-]{16,})/i, { timeout: 180_000 });
  }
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

  expect(result?.status).toBe(401);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC16-N A used reset link cannot be used again', negative, async ({ app }) => {
  await app.session.signOut();
  await app.page.goto(state.get('resetLink'));

  const expired = app.page.getByText(/invalid|expired|already/i).first();
  await expect(app.passwordReset.passwordInputs.first().or(expired).first()).toBeVisible();
  if (await expired.isVisible()) return;

  const result = await app.passwordReset.setPassword(newPassword());

  await expectRejected(app.page, result);
});

test('TC18-N The new password is case sensitive', negative, async ({ app }) => {
  const wrongCase = state.get('newPassword').toUpperCase();
  await app.session.signOut();

  const result = await app.login.submit(state.get('agent').email, wrongCase);

  expect(result?.status).toBe(401);
  await expect(app.page).toHaveURL(/\/login/);
});

test('TC18 Login with the new password succeeds', smoke, async ({ app }) => {
  state.get('newPassword');

  await app.session.loginAs('agent');

  await expect(app.login.logoutButton).toBeVisible();
});

// ---------------------------------------------------------------- Self Statement and CSV

test('TC19 Self Statement contains the expected transaction data', smoke, async ({ app }) => {
  await app.session.loginAs('agent');
  await app.statement.goto();

  const rows = await app.statement.entries();
  const { headers } = await app.statement.readTable();

  expect(headers).toEqual(STATEMENT_COLUMNS);
  expect(rows).toContainEqual(
    expect.objectContaining({ trnxId: state.get('systemTrnxId'), credit: amounts.systemDeposit }),
  );
  expect(rows).toContainEqual(
    expect.objectContaining({ trnxId: state.get('agentTrnxId'), debit: amounts.customerDeposit }),
  );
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
