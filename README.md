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

- Google Sheet: **ADD_SHEET_LINK_HERE**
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
| `MAIL_MODE` | `manual` (default) or `gmail`. |

### Login OTP and password reset

Agent login needs an emailed OTP, and the password reset arrives as an emailed link.

- **manual:** when the terminal asks, type the newest OTP in the test browser and click Verify. For the reset, copy the link from the email into the test browser's address bar. The OTP expires after 2 minutes.
- **gmail:** fully automatic through the Gmail API. Enable the Gmail API in Google Cloud, create an OAuth client, obtain a refresh token with the `gmail.readonly` scope, and fill in the three `GMAIL_*` values.

## Run

```bash
npm run test:headed   # regression, visible browser
npm run test:smoke    # smoke group, visible browser
npm run report        # open the HTML report of the last run
```

Each run registers a new Agent. A video of the run is saved in `recordings/`, and the CSV in `output/`.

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

**ADD_VIDEO_LINK_HERE**

<!-- Copy the file from recordings/ to docs/video/ and link it, e.g. [Watch](docs/video/demo.webm).
     To get an inline player, drag an .mp4 into this README in GitHub's web editor. -->

## Regression test result

**SCREENSHOT_PENDING**

<!-- After `npm run test:headed`, run `npm run report`, save a screenshot as
     docs/screenshots/regression.png and replace the line above with:
     ![Regression result](docs/screenshots/regression.png) -->

## Smoke test result

**SCREENSHOT_PENDING**

<!-- After `npm run test:smoke`, run `npm run report`, save a screenshot as
     docs/screenshots/smoke.png and replace the line above with:
     ![Smoke result](docs/screenshots/smoke.png) -->
