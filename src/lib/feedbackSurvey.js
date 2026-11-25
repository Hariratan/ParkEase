/**
 * Feedback survey and problem-report definitions.
 *
 * The option labels here are the contract: they are stored in Postgres, sent to
 * the `sync-to-google-sheets` Edge Function and written into the workbook
 * columns as-is. Changing a label means changing the database check constraint
 * (migration 0012) at the same time.
 *
 * Pure data + pure functions, so the payload contract can be unit-tested.
 */

export const FEEDBACK_SURVEY_FIELDS = [
  {
    key: 'overallExperience',
    label: 'Overall ParkEase experience',
    hint: 'How has the app been for you so far?',
    options: [
      { value: 'Excellent', hint: 'Everything I needed worked well' },
      { value: 'Good', hint: 'Mostly smooth, a few small gaps' },
      { value: 'Average', hint: 'Usable, but nothing special' },
      { value: 'Poor', hint: 'Frequently frustrating' },
      { value: 'Very Poor', hint: 'Hard to use at all' },
    ],
  },
  {
    key: 'easeOfUse',
    label: 'Ease of navigation and use',
    hint: 'Finding an area, a slot and your bookings.',
    options: [
      { value: 'Very Easy', hint: 'No confusion at any step' },
      { value: 'Easy', hint: 'Found what I needed quickly' },
      { value: 'Neutral', hint: 'Some steps took a second look' },
      { value: 'Difficult', hint: 'I needed to guess or retry' },
      { value: 'Very Difficult', hint: 'I could not complete a task' },
    ],
  },
  {
    key: 'uiDesign',
    label: 'UI design',
    hint: 'Layout, colour, typography and clarity.',
    options: [
      { value: 'Excellent and attractive', hint: 'Looks polished and is easy to read' },
      { value: 'Good and user-friendly', hint: 'Clean and comfortable' },
      { value: 'Average', hint: 'Works, but feels plain' },
      { value: 'Needs improvement', hint: 'Some screens are hard to follow' },
      { value: 'Poor', hint: 'Cluttered or confusing' },
    ],
  },
  {
    key: 'featureUsefulness',
    label: 'Feature usefulness',
    hint: 'Parking search, map, availability and bookings.',
    options: [
      { value: 'Extremely Useful', hint: 'I use it every time' },
      { value: 'Very Useful', hint: 'It saves me real time' },
      { value: 'Moderately Useful', hint: 'Helpful now and then' },
      { value: 'Slightly Useful', hint: 'Rarely needed' },
      { value: 'Not Useful', hint: 'I would not use these features' },
    ],
  },
  {
    key: 'recommendParkEase',
    label: 'Would you recommend ParkEase?',
    hint: 'To another LPU student.',
    options: [
      { value: 'Definitely Yes', hint: 'Without hesitation' },
      { value: 'Probably Yes', hint: 'With a small caveat' },
      { value: 'Not Sure', hint: 'Depends on what they need' },
      { value: 'Probably Not', hint: 'They would be better off asking around' },
      { value: 'Definitely Not', hint: 'I would not recommend it' },
    ],
  },
];

export const FEEDBACK_SURVEY_KEYS = FEEDBACK_SURVEY_FIELDS.map((field) => field.key);

export const PROBLEM_CATEGORIES = [
  { value: 'App Bug', hint: 'A screen or action does not work' },
  { value: 'Login/Registration Issue', hint: 'Signing in, verifying email, resetting a password' },
  { value: 'Navigation/Map Issue', hint: 'A page, link or map pin is wrong' },
  { value: 'Booking Interface Issue — Demo', hint: 'Slot board, hold or booking screen' },
  { value: 'Display/UI Issue', hint: 'Layout, text or styling is broken' },
  { value: 'Other', hint: 'Anything not listed above' },
];

export const PROBLEM_SEVERITIES = [
  { value: 'Low', hint: 'Cosmetic or easy to work around' },
  { value: 'Medium', hint: 'Slows me down but I can finish' },
  { value: 'High', hint: 'Blocks a task completely' },
];

export const CONTACT_PERMISSIONS = [
  { value: 'Yes', hint: 'An administrator may email me about this report' },
  { value: 'No', hint: 'Do not contact me; the report is enough' },
];

export const SUGGESTIONS_MAX = 1000;
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1500;

export function emptyFeedbackSurvey() {
  return {
    overallExperience: '',
    easeOfUse: '',
    uiDesign: '',
    featureUsefulness: '',
    recommendParkEase: '',
    suggestions: '',
  };
}

export function emptyProblemReport() {
  return {
    problemCategory: '',
    severity: '',
    problemDescription: '',
    contactPermission: '',
  };
}

/** Field-level validation for the survey. Mirrors the SQL checks. */
export function validateFeedbackSurvey(values) {
  const errors = {};

  for (const field of FEEDBACK_SURVEY_FIELDS) {
    if (!values[field.key]) errors[field.key] = 'Choose one option.';
  }

  const suggestions = String(values.suggestions ?? '').trim();
  if (suggestions.length > SUGGESTIONS_MAX) {
    errors.suggestions = `Keep this under ${SUGGESTIONS_MAX} characters.`;
  }

  return errors;
}

/** Field-level validation for a problem report. Mirrors the SQL checks. */
export function validateProblemReport(values) {
  const errors = {};

  if (!values.problemCategory) errors.problemCategory = 'Choose the problem category.';
  if (!values.severity) errors.severity = 'Choose how severe the problem is.';

  const description = String(values.problemDescription ?? '').trim();
  if (description.length < DESCRIPTION_MIN) {
    errors.problemDescription = `Describe the problem in at least ${DESCRIPTION_MIN} characters.`;
  } else if (description.length > DESCRIPTION_MAX) {
    errors.problemDescription = `Keep the description under ${DESCRIPTION_MAX} characters.`;
  }

  if (values.contactPermission !== 'Yes' && values.contactPermission !== 'No') {
    errors.contactPermission = 'Choose whether an administrator may contact you.';
  }

  return errors;
}

export function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

/**
 * Payload for the `sync-to-google-sheets` Edge Function, action "feedback".
 * Exactly the nine fields the Apps Script maps to the Give Feedback columns —
 * no user id, no extra internal column.
 */
export function buildFeedbackSheetPayload(profile, values) {
  return {
    studentName: String(profile?.full_name ?? '').trim(),
    email: String(profile?.email ?? '').trim(),
    overallExperience: values.overallExperience ?? '',
    easeOfUse: values.easeOfUse ?? '',
    uiDesign: values.uiDesign ?? '',
    featureUsefulness: values.featureUsefulness ?? '',
    recommendParkEase: values.recommendParkEase ?? '',
    suggestions: String(values.suggestions ?? '').trim(),
  };
}

/**
 * Payload for action "problem".
 * Contact permission is sent as "Yes"/"No" because that is how the sheet reads.
 */
export function buildProblemSheetPayload(profile, values) {
  return {
    studentName: String(profile?.full_name ?? '').trim(),
    email: String(profile?.email ?? '').trim(),
    problemCategory: values.problemCategory ?? '',
    severity: values.severity ?? '',
    problemDescription: String(values.problemDescription ?? '').trim(),
    contactPermission: values.contactPermission === 'Yes' ? 'Yes' : 'No',
  };
}

/**
 * Decide what the browser may claim about the Google Sheets copy.
 *
 * The Edge Function answers { success: true, row: n } only after Apps Script
 * confirms the appended row. Anything else — a rejected script, an unreadable
 * response, a missing row number — is a failed copy, never a success.
 */
export function interpretSyncResult(result) {
  if (result?.success === true && typeof result?.row === 'number' && result.row > 1) {
    return { synced: true, code: null };
  }

  const code =
    typeof result?.error?.code === 'string' && result.error.code
      ? result.error.code.slice(0, 60)
      : 'not_confirmed';

  return { synced: false, code };
}

/** The six answer fields only — what the SQL function accepts. */
export function feedbackSurveyPayload(values) {
  return {
    overallExperience: values.overallExperience ?? '',
    easeOfUse: values.easeOfUse ?? '',
    uiDesign: values.uiDesign ?? '',
    featureUsefulness: values.featureUsefulness ?? '',
    recommendParkEase: values.recommendParkEase ?? '',
    suggestions: String(values.suggestions ?? '').trim(),
  };
}

/** The four answer fields only — what the SQL function accepts. */
export function problemReportPayload(values) {
  return {
    problemCategory: values.problemCategory ?? '',
    severity: values.severity ?? '',
    problemDescription: String(values.problemDescription ?? '').trim(),
    contactPermission: values.contactPermission === 'Yes' ? 'Yes' : 'No',
  };
}
