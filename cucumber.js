// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/quiz.feature`. cucumber-js 12 adds the paths of the command
// line to the `paths` of this file instead of using them alone, so `paths` is
// left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

// The default is the local DDEV project that .github/scripts/build-ddev-site.sh builds (project "swaggeruisteps"):
// the pack's API docs demo (site/server.js), the docs page with two small made-up APIs. LAUNCH_URL points the suite
// at another site (the standalone way of .github/scripts/start-standalone.sh: LAUNCH_URL=http://127.0.0.1:18090).
const launchUrl = (process.env.LAUNCH_URL || 'https://swaggeruisteps.ddev.site').replace(/\/+$/, '');

// The workspace's shared password; API_PASSWORD changes it.
const password = process.env.API_PASSWORD || 'dD.123123ddd';

/** An account of the users registry: the API_<HANDLE>_USER, _PASSWORD, _KEY and _TOKEN variables replace its values. */
function account(handle, username, apiKey, token) {
  const env = `API_${handle.toUpperCase()}`;
  return {
    username: process.env[`${env}_USER`] || username,
    password: process.env[`${env}_PASSWORD`] || password,
    apiKey: process.env[`${env}_KEY`] || apiKey,
    token: process.env[`${env}_TOKEN`] || token,
  };
}

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // This pack (a project lists node_modules/@webship-js/swagger-ui-steps/tests/step-definitions/**/*.js instead).
    ],
    // FEATURES=tests/features/authorize.feature,tests/features/try-it-out.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@schemas runs a lane. The default leaves out work in progress and the assertions that
    // must fail (tests/check-must-fail.js runs them).
    tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail',
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // The API docs page: its path on the launch URL (API_DOCS_PATH; "/" on the demo, "/docs" or "/swagger-ui/" on
      // many services) and how long a step waits for it (seconds).
      apiDocs: {
        path: process.env.API_DOCS_PATH || '/',
        wait: Number(process.env.API_DOCS_WAIT || 20),
      },
      // The ceilings of webship-js's waitBudget, in ms (WEBSHIP_WAIT_LOOKUP, _STEP and _PAGE win): lookup is how long a
      // step looks again for what follows at once (the filter, the error box, the deep link), and how long a click or
      // a field is looked for; page is the wait for the docs page, a response or a dialog when apiDocs.wait is unset.
      timeouts: { lookup: 5000, step: 10000, page: 30000 },
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario.
      javascript: { mode: process.env.WEBSHIP_JS_ERROR_MODE || 'warn', levels: ['error'], beforeScenario: false, afterScenario: true },
      // The accounts of the API, by handle: the credentials `I authorize "<scheme>" as "<handle>"` types in the
      // authorization dialog (the API key, the bearer token, or the username and password, as the scheme takes). They
      // are configuration, not test data: the build of the demo writes them to its accounts file
      // (.github/scripts/build-ddev-site.sh, or the Webship Workspace's builder), and a feature never makes or deletes
      // one. The demo's keys and tokens are made up.
      users: {
        administrator: account('administrator', 'administrator', 'demo-key-administrator', 'demo-token-administrator'),
        editor: account('editor', 'editor', 'demo-key-editor', 'demo-token-editor'),
        viewer: account('viewer', 'viewer', 'demo-key-viewer', 'demo-token-viewer'),
      },
      minWaitTime: {
        page: 3000,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
