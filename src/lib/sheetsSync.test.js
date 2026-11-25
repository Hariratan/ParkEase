import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FEEDBACK_HEADERS,
  PROBLEM_HEADERS,
  buildSheetRow,
  handleRequest,
  isAppsScriptUrl,
} from '../../supabase/functions/sync-to-google-sheets/index.ts';

/**
 * The Edge Function builds the workbook row itself, so these tests pin the
 * column order against the tabs in the spreadsheet. A silent failure in exactly
 * this mapping is what makes an "append" land in the wrong place.
 */

const feedback = {
  studentName: '  Ayushmaan Singh ',
  email: '  AYUSHMAAN@LPU.CO.IN ',
  overallExperience: 'Excellent',
  easeOfUse: 'Very Easy',
  uiDesign: 'Excellent and attractive',
  featureUsefulness: 'Extremely Useful',
  recommendParkEase: 'Definitely Yes',
  suggestions: '  Add a saved-slots list.  ',
};

const problem = {
  studentName: 'Ayushmaan Singh',
  email: 'ayushmaan@lpu.co.in',
  problemCategory: 'Booking Interface Issue — Demo',
  severity: 'High',
  problemDescription: '  The slot board stayed empty after a refresh.  ',
  contactPermission: 'Yes',
};

describe('workbook headers', () => {
  it('matches the Give Feedback tab exactly', () => {
    expect(FEEDBACK_HEADERS).toEqual([
      'Timestamp',
      'Student Name',
      'Email',
      'Overall Experience',
      'Ease of Use',
      'UI Design',
      'Feature Usefulness',
      'Recommend ParkEase',
      'Suggestions',
    ]);
  });

  it('matches the Raise a Problem tab exactly', () => {
    expect(PROBLEM_HEADERS).toEqual([
      'Timestamp',
      'Student Name',
      'Email',
      'Problem Category',
      'Severity',
      'Problem Description',
      'Contact Permission',
      'Status',
    ]);
  });
});

describe('feedback row', () => {
  it('writes eight data columns in header order, with the timestamp left to the script', () => {
    const row = buildSheetRow('feedback', feedback);
    expect(row.ok).toBe(true);
    expect(row.headers).toEqual(FEEDBACK_HEADERS);
    expect(row.values).toEqual([
      'Ayushmaan Singh',
      'ayushmaan@lpu.co.in',
      'Excellent',
      'Very Easy',
      'Excellent and attractive',
      'Extremely Useful',
      'Definitely Yes',
      'Add a saved-slots list.',
    ]);
    expect(row.values.length + 1).toBe(FEEDBACK_HEADERS.length);
  });

  it('rejects a value outside the fixed choices', () => {
    const row = buildSheetRow('feedback', { ...feedback, overallExperience: 'Great' });
    expect(row.ok).toBe(false);
    expect(row.error.code).toBe('invalid_option');
  });

  it('rejects a missing identity', () => {
    expect(buildSheetRow('feedback', { ...feedback, studentName: '  ' }).ok).toBe(false);
    expect(buildSheetRow('feedback', { ...feedback, email: 'not-an-email' }).ok).toBe(false);
  });
});

describe('problem row', () => {
  it('writes seven data columns ending in the New status', () => {
    const row = buildSheetRow('problem', problem);
    expect(row.ok).toBe(true);
    expect(row.headers).toEqual(PROBLEM_HEADERS);
    expect(row.values).toEqual([
      'Ayushmaan Singh',
      'ayushmaan@lpu.co.in',
      'Booking Interface Issue — Demo',
      'High',
      'The slot board stayed empty after a refresh.',
      'Yes',
      'New',
    ]);
    expect(row.values.length + 1).toBe(PROBLEM_HEADERS.length);
  });

  it('rejects an unknown category, a bad severity, a short description or a missing answer', () => {
    expect(buildSheetRow('problem', { ...problem, problemCategory: 'Everything' }).ok).toBe(false);
    expect(buildSheetRow('problem', { ...problem, severity: 'Urgent' }).ok).toBe(false);
    expect(buildSheetRow('problem', { ...problem, problemDescription: 'broken' }).ok).toBe(false);
    expect(buildSheetRow('problem', { ...problem, contactPermission: 'Maybe' }).ok).toBe(false);
  });
});

describe('action and URL guards', () => {
  it('rejects an unknown action', () => {
    expect(buildSheetRow('newsletter', {})).toEqual({
      ok: false,
      error: { code: 'unknown_action', message: 'action must be "feedback" or "problem".' },
    });
  });

  it('accepts the deployed /exec URL', () => {
    expect(
      isAppsScriptUrl('https://script.google.com/macros/s/AKfycbx123_-abcdef/exec'),
    ).toBe(true);
  });

  it('rejects the Markdown-wrapped URL that broke the first deployment', () => {
    expect(
      isAppsScriptUrl(
        '[https://script.google.com/macros/s/AKfycbx123_-abcdef/exec](https://script.google.com/macros/s/AKfycbx123_-abcdef/exec)',
      ),
    ).toBe(false);
    expect(isAppsScriptUrl('"https://script.google.com/macros/s/AKfycbx/exec"')).toBe(false);
    expect(isAppsScriptUrl('https://script.google.com/macros/s/AKfycbx/dev')).toBe(false);
    expect(isAppsScriptUrl('http://script.google.com/macros/s/AKfycbx/exec')).toBe(false);
  });
});

/* ------------------------------------------------------------------------- */
/* The HTTP handler, with fetch stubbed.                                      */
/* ------------------------------------------------------------------------- */

const ENV = {
  SUPABASE_URL: 'https://demo.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key-not-a-secret',
  SUPABASE_SERVICE_ROLE_KEY: 'service-role-token',
  GOOGLE_APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbx123/exec',
  GOOGLE_SHEETS_SHARED_SECRET: 'test-shared-secret',
};

const PROFILE = { full_name: 'Profile Name', email: 'profile@lpu.co.in' };

function fakeResponse(body, { status = 200, headers = {} } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (key) => headers[key] ?? null },
    json: async () => body,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

function installFetch(scriptResponse, { calls = [] } = {}) {
  const fetchMock = vi.fn(async (url, options = {}) => {
    calls.push({ url: String(url), options });

    if (String(url).endsWith('/auth/v1/user')) {
      return fakeResponse({ id: 'user-1', email: 'profile@lpu.co.in' });
    }
    if (String(url).includes('/rest/v1/profiles')) {
      return fakeResponse([PROFILE]);
    }
    if (
      String(url).startsWith('https://script.google.com/') ||
      String(url).startsWith('https://script.googleusercontent.com/')
    ) {
      return typeof scriptResponse === 'function' ? scriptResponse(url, options) : scriptResponse;
    }
    return fakeResponse({}, { status: 404 });
  });

  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, calls };
}

function makeRequest(body, { token = 'valid-token' } = {}) {
  return new Request('https://function.test/sync', {
    method: 'POST',
    headers: token
      ? { authorization: `Bearer ${token}`, 'content-type': 'application/json' }
      : { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('sync-to-google-sheets handler', () => {
  beforeEach(() => {
    globalThis.Deno = { env: { get: (key) => ENV[key] ?? '' } };
  });

  afterEach(() => {
    delete globalThis.Deno;
    vi.unstubAllGlobals();
  });

  it('returns success only when the script confirms the appended row', async () => {
    const { calls } = installFetch(
      fakeResponse({ success: true, row: 42, sheet: 'Give Feedback' }),
    );

    const response = await handleRequest(
      makeRequest({ action: 'feedback', submissionId: 'row-1', data: feedback }),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({ success: true, action: 'feedback', row: 42, sheet: 'Give Feedback' });

    const toScript = calls.find((call) => call.url.includes('script.google.com'));
    const sent = JSON.parse(toScript.options.body);
    expect(sent.secret).toBe(ENV.GOOGLE_SHEETS_SHARED_SECRET);
    expect(sent.action).toBe('feedback');
    expect(sent.submissionId).toBe('row-1');
    expect(sent.row).toHaveLength(8);
    // The workbook gets the profile identity, not whatever the browser typed.
    expect(sent.row[0]).toBe('Profile Name');
  });

  it('treats a script-declared failure as a failure, not a success', async () => {
    installFetch(
      fakeResponse({
        success: false,
        error: { code: 'headers_mismatch', message: 'Column 2 of "Give Feedback" should be "Student Name".' },
      }),
    );

    const response = await handleRequest(makeRequest({ action: 'feedback', data: feedback }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.success).toBe(false);
    expect(payload.error.code).toBe('headers_mismatch');
  });

  it('names the fields of a legacy reply so a stale deployment is obvious', async () => {
    installFetch(fakeResponse({ status: 'ok', message: 'row added' }));

    const response = await handleRequest(makeRequest({ action: 'ping' }, { token: '' }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.error.code).toBe('script_rejected');
    expect(payload.error.message).toContain('status, message');
    expect(payload.error.message).toMatch(/older version/i);
  });

  it('passes a plain-string error from an older script through', async () => {
    installFetch(fakeResponse({ success: false, error: 'Invalid shared secret' }));

    const response = await handleRequest(makeRequest({ action: 'ping' }, { token: '' }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.error.message).toBe('Invalid shared secret');
  });

  it('treats a non-JSON reply as a failure', async () => {
    installFetch(fakeResponse('<html>Sign in – Google Accounts</html>'));

    const response = await handleRequest(makeRequest({ action: 'problem', data: problem }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.error.code).toBe('invalid_response');
  });

  it('treats success without a row number as a failure', async () => {
    installFetch(fakeResponse({ success: true }));

    const response = await handleRequest(makeRequest({ action: 'problem', data: problem }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.error.code).toBe('row_not_confirmed');
  });

  it('follows the redirect Google answers a Web App POST with', async () => {
    let step = 0;
    installFetch(() => {
      step += 1;
      if (step === 1) {
        return fakeResponse('', { status: 302, headers: { location: 'https://script.googleusercontent.com/macros/echo?x=1' } });
      }
      return fakeResponse({ success: true, row: 7, sheet: 'Raise a Problem' });
    });

    const response = await handleRequest(makeRequest({ action: 'problem', data: problem }));

    expect(response.status).toBe(200);
    expect((await response.json()).row).toBe(7);
  });

  it('reports an HTTP failure from Apps Script', async () => {
    installFetch(fakeResponse({ message: 'oops' }, { status: 500 }));

    const response = await handleRequest(makeRequest({ action: 'feedback', data: feedback }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.error.code).toBe('apps_script_http_500');
  });

  it('accepts the Supabase dashboard test console, which sends the service key', async () => {
    const { calls } = installFetch(fakeResponse({ success: true, row: 12, sheet: 'Give Feedback' }));

    const response = await handleRequest(
      makeRequest(
        {
          action: 'feedback',
          data: {
            ...feedback,
            studentName: 'ParkEase Test',
            email: 'test@example.com',
          },
        },
        { token: ENV.SUPABASE_SERVICE_ROLE_KEY },
      ),
    );
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.success).toBe(true);

    const toScript = calls.find((call) => call.url.includes('script.google.com'));
    const sent = JSON.parse(toScript.options.body);
    // No session to read a profile from: the payload identity is used as-is.
    expect(sent.row[0]).toBe('ParkEase Test');
    expect(sent.row[1]).toBe('test@example.com');
  });

  it('lets the app\'s own client headers through the preflight', async () => {
    // supabaseClient.js sets x-application-name globally; the browser sends it in
    // the preflight, and a missing entry in Access-Control-Allow-Headers means the
    // POST is never sent (the "OPTIONS 200, no POST" bug).
    const response = await handleRequest(
      new Request('https://function.test/sync', {
        method: 'OPTIONS',
        headers: {
          origin: 'https://parkease-theta.vercel.app',
          'access-control-request-method': 'POST',
          'access-control-request-headers':
            'authorization,apikey,content-type,x-client-info,x-application-name',
        },
      }),
    );

    const allowed = response.headers.get('access-control-allow-headers') ?? '';

    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(allowed).toContain('x-application-name');
    expect(allowed).toContain('authorization');
    expect(response.headers.get('access-control-allow-methods')).toContain('POST');
  });

  it('keeps x-application-name allowed even without a preflight echo', async () => {
    const response = await handleRequest(new Request('https://function.test/sync', { method: 'OPTIONS' }));
    expect(response.headers.get('access-control-allow-headers')).toContain('x-application-name');
  });

  it('answers ping without any session, for the Supabase dashboard tester', async () => {
    const { calls } = installFetch(
      fakeResponse({
        success: true,
        action: 'ping',
        spreadsheet: 'ParkEase',
        tabs: ['Dashboard', 'Give Feedback', 'Raise a Problem'],
        headers: {
          feedback: FEEDBACK_HEADERS,
          problem: PROBLEM_HEADERS,
        },
      }),
    );

    const response = await handleRequest(makeRequest({ action: 'ping' }, { token: '' }));
    const payload = await response.json();
    const text = JSON.stringify(payload);

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      success: true,
      action: 'ping',
      checks: {
        spreadsheetReadable: true,
        tabs: { feedback: true, problem: true },
        headers: { feedback: true, problem: true },
        hints: [],
      },
    });

    // Read-only and anonymous: it must not reveal the workbook name, a secret or
    // any row content.
    expect(text).not.toContain('ParkEase');
    expect(text).not.toContain(ENV.GOOGLE_SHEETS_SHARED_SECRET);
    expect(text).not.toContain('studentName');

    const toScript = calls.find((call) => call.url.includes('script.google.com'));
    expect(JSON.parse(toScript.options.body)).toMatchObject({ action: 'ping', secret: ENV.GOOGLE_SHEETS_SHARED_SECRET });
  });

  it('explains a missing tab or a wrong header row in the ping answer', async () => {
    installFetch(
      fakeResponse({
        success: true,
        action: 'ping',
        spreadsheet: 'ParkEase',
        tabs: ['Dashboard'],
        headers: { feedback: null, problem: null },
      }),
    );

    const response = await handleRequest(makeRequest({ action: 'ping' }, { token: '' }));
    const payload = await response.json();

    expect(response.status).toBe(200);
    expect(payload.checks.tabs).toEqual({ feedback: false, problem: false });
    expect(payload.checks.hints.join(' ')).toMatch(/Give Feedback/);
    expect(payload.checks.hints.join(' ')).toMatch(/Raise a Problem/);
  });

  it('reports a script failure during ping instead of a false success', async () => {
    installFetch(fakeResponse({ success: false, error: { code: 'script_error', message: 'boom' } }));

    const response = await handleRequest(makeRequest({ action: 'ping' }, { token: '' }));
    const payload = await response.json();

    expect(response.status).toBe(502);
    expect(payload.success).toBe(false);
    expect(payload.error.code).toBe('script_error');
  });

  it('refuses a call without a valid session', async () => {
    installFetch(fakeResponse({ success: true, row: 2 }));

    const anonymous = await handleRequest(makeRequest({ action: 'feedback', data: feedback }, { token: '' }));
    expect(anonymous.status).toBe(401);
  });

  it('refuses an unknown action and an invalid row', async () => {
    installFetch(fakeResponse({ success: true, row: 2 }));

    expect((await handleRequest(makeRequest({ action: 'newsletter', data: feedback }))).status).toBe(400);
    expect((await handleRequest(makeRequest({ action: 'feedback', data: { ...feedback, overallExperience: 'Great' } }))).status).toBe(400);
  });

  it('refuses to run when its own secrets are missing', async () => {
    globalThis.Deno = { env: { get: () => '' } };
    installFetch(fakeResponse({ success: true, row: 2 }));

    const response = await handleRequest(makeRequest({ action: 'feedback', data: feedback }));
    const payload = await response.json();

    expect(response.status).toBe(500);
    expect(payload.error.code).toBe('not_configured');
  });
});
