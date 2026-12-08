# DMoney Portal UI Automation

End-to-end automation of the Agent journey on <https://dmoneyportal.roadtocareer.net>, written with **Playwright**, **TypeScript** and the **Page Object Model**.

## Scenario

1. Register a new Agent from the Sign Up page
2. Admin activates the Agent
3. System deposits 2000 Tk to the Agent
4. Agent checks the balance and deposits 500 Tk to an existing Customer
5. Agent logs out and resets the password
6. Old password fails, new password works
7. Self Statement is exported to `output/self_statement_YYYY-MM-DD.csv`

## Test cases

- Google Sheet: [DMoney Test Cases (Google Sheet)](https://docs.google.com/spreadsheets/d/14PahcaaY-LFIIF1JOiFskvTefdJZyvi6iE_3zn4BEoI/edit?usp=sharing)
- Source file: [docs/DMoney_Test_Cases.xlsx](docs/DMoney_Test_Cases.xlsx)

| Group | Count | Command |
| --- | --- | --- |
| Regression (all) | 39 | `npm test` |
| Smoke (`@smoke`, positive only) | 19 | `npm run test:smoke` |
| Negative (`@negative`) | 20 | `npx playwright test --grep @negative` |

Every coverage item (TC01 to TC20) has a negative case. TC17 (old password fails) is negative by nature, so it has no positive twin and is not in the smoke group. The negative group depends on data created by the positive cases, so run it as part of the regression suite.

## Setup

Requires Node.js 20.12 or newer.

```bash
npm install
npx playwright install chromium
cp .env.example .env      # Windows: copy .env.example .env
```

In `.env`, set:

| Variable | Value |
| --- | --- |
| `GMAIL_ADDRESS` | A Gmail inbox you can open. Each run registers a `+agent...` alias of it. |
| `CUSTOMER_PHONE` | Phone number of an existing **active** Customer with a balance below 9,500 Tk. |
| `MAIL_MODE` | `gmail` (recommended, fully automatic) or `manual`. |
| `GMAIL_APP_PASSWORD` | Only for `gmail` mode: a Google App Password for the inbox above. |

### Login OTP and password reset

Agent login needs an emailed OTP, and the password reset arrives as an emailed link.

- **gmail (recommended):** the test reads the OTP and the reset link from the inbox over IMAP, so the whole journey runs without any manual step. Turn on 2-Step Verification for the Google account, create an App Password at <https://myaccount.google.com/apppasswords>, and put it in `.env` as `GMAIL_APP_PASSWORD`. Set `MAIL_MODE=gmail`.
- **manual:** when the red banner asks for it, type the newest OTP in the test browser and click Verify. For the reset, copy the link address from the email and save it to the file the banner names (`Get-Clipboard | Set-Content output\reset-link.txt` on Windows, from a second terminal).

## Run

```bash
npm run test:headed   # regression, visible browser
npm run test:smoke    # smoke group, visible browser
npm run report        # open the HTML report of the last run
```

Each run registers a new Agent. A video of the run is saved in `recordings/`, and the CSV in `output/`. The password reset test takes the reset link from the inbox, so the portal must be able to send email to the `+agent` alias.

## Project structure

```
├── playwright.config.ts
├── src
│   ├── pages/        # Page Objects: locators and page actions
│   ├── fixtures/     # shared page, video recording, login session
│   └── utils/        # env, test data, API capture, mail reader, CSV
├── tests
│   ├── agent-journey.spec.ts   # TC01 to TC20, positive and negative
│   └── global-setup.ts         # clears data from the previous run
└── docs              # test cases, screenshots, video
```

## Demo video (headed run)

Full regression run in headed mode: [Watch the full headed run (Google Drive)](https://drive.google.com/file/d/1rR5Gzi25foIt6LxoD8d5L4oPb9kWChO8/view?usp=sharing)

## Regression test result

All 39 tests (positive and negative) pass.

![Regression Test Result](docs/screenshots/regression-result.png)

## Smoke test result

The 19 positive tests (`@smoke`) pass.

![SmokeTest Result](docs/screenshots/smoke-result.png)
