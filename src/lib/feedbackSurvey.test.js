import { describe, expect, it } from 'vitest';
import {
  FEEDBACK_SURVEY_FIELDS,
  PROBLEM_CATEGORIES,
  PROBLEM_SEVERITIES,
  buildFeedbackSheetPayload,
  buildProblemSheetPayload,
  interpretSyncResult,
  emptyFeedbackSurvey,
  emptyProblemReport,
  feedbackSurveyPayload,
  problemReportPayload,
  validateFeedbackSurvey,
  validateProblemReport,
} from './feedbackSurvey';

/**
 * These tests pin the Google Sheets contract. The Apps Script maps payload keys
 * to columns, so a renamed or extra key is a silent data loss in the workbook.
 */

const profile = { full_name: 'Ayushmaan Singh', email: 'ayushmaan@lpu.co.in', id: 'should-not-leak' };

const surveyValues = {
  overallExperience: 'Excellent',
  easeOfUse: 'Very Easy',
  uiDesign: 'Excellent and attractive',
  featureUsefulness: 'Extremely Useful',
  recommendParkEase: 'Definitely Yes',
  suggestions: '  Add a saved-slots list.  ',
};

const problemValues = {
  problemCategory: 'Booking Interface Issue — Demo',
  severity: 'High',
  problemDescription: '  The slot board stayed empty after a refresh.  ',
  contactPermission: 'Yes',
};

describe('option lists', () => {
  it('uses the five exact labels for every survey question', () => {
    expect(FEEDBACK_SURVEY_FIELDS).toHaveLength(5);
    expect(FEEDBACK_SURVEY_FIELDS[0].options.map((o) => o.value)).toEqual([
      'Excellent',
      'Good',
      'Average',
      'Poor',
      'Very Poor',
    ]);
    expect(FEEDBACK_SURVEY_FIELDS[4].options.map((o) => o.value)).toEqual([
      'Definitely Yes',
      'Probably Yes',
      'Not Sure',
      'Probably Not',
      'Definitely Not',
    ]);
  });

  it('keeps the problem categories and severities in sync with the SQL checks', () => {
    expect(PROBLEM_CATEGORIES.map((o) => o.value)).toEqual([
      'App Bug',
      'Login/Registration Issue',
      'Navigation/Map Issue',
      'Booking Interface Issue — Demo',
      'Display/UI Issue',
      'Other',
    ]);
    expect(PROBLEM_SEVERITIES.map((o) => o.value)).toEqual(['Low', 'Medium', 'High']);
  });
});

describe('feedback payload', () => {
  it('has exactly the nine field names the Apps Script expects', () => {
    const payload = buildFeedbackSheetPayload(profile, surveyValues);
    expect(Object.keys(payload)).toEqual([
      'studentName',
      'email',
      'overallExperience',
      'easeOfUse',
      'uiDesign',
      'featureUsefulness',
      'recommendParkEase',
      'suggestions',
    ]);
  });

  it('carries the answers, the student identity and a trimmed suggestion', () => {
    const payload = buildFeedbackSheetPayload(profile, surveyValues);
    expect(payload.studentName).toBe('Ayushmaan Singh');
    expect(payload.email).toBe('ayushmaan@lpu.co.in');
    expect(payload.overallExperience).toBe('Excellent');
    expect(payload.suggestions).toBe('Add a saved-slots list.');
  });

  it('leaks no internal identifiers into the workbook', () => {
    const payload = buildFeedbackSheetPayload(profile, surveyValues);
    expect(JSON.stringify(payload)).not.toContain('should-not-leak');
    expect(payload).not.toHaveProperty('userId');
    expect(payload).not.toHaveProperty('id');
  });

  it('sends only the six answer fields to Supabase', () => {
    const payload = feedbackSurveyPayload(surveyValues);
    expect(Object.keys(payload)).toEqual([
      'overallExperience',
      'easeOfUse',
      'uiDesign',
      'featureUsefulness',
      'recommendParkEase',
      'suggestions',
    ]);
  });
});

describe('problem payload', () => {
  it('has exactly the eight field names the Apps Script expects', () => {
    const payload = buildProblemSheetPayload(profile, problemValues);
    expect(Object.keys(payload)).toEqual([
      'studentName',
      'email',
      'problemCategory',
      'severity',
      'problemDescription',
      'contactPermission',
    ]);
  });

  it('sends contact permission as Yes / No', () => {
    expect(buildProblemSheetPayload(profile, problemValues).contactPermission).toBe('Yes');
    expect(
      buildProblemSheetPayload(profile, { ...problemValues, contactPermission: 'No' }).contactPermission,
    ).toBe('No');
  });

  it('trims the description and never sends a missing one as undefined', () => {
    expect(buildProblemSheetPayload(profile, problemValues).problemDescription).toBe(
      'The slot board stayed empty after a refresh.',
    );
    expect(
      buildProblemSheetPayload(profile, { ...problemValues, problemDescription: undefined })
        .problemDescription,
    ).toBe('');
  });

  it('sends only the four answer fields to Supabase, with the em dash intact', () => {
    const payload = problemReportPayload(problemValues);
    expect(Object.keys(payload)).toEqual([
      'problemCategory',
      'severity',
      'problemDescription',
      'contactPermission',
    ]);
    expect(payload.problemCategory).toBe('Booking Interface Issue — Demo');
  });
});

describe('validation', () => {
  it('reports every unanswered survey question', () => {
    const errors = validateFeedbackSurvey(emptyFeedbackSurvey());
    expect(Object.keys(errors)).toEqual([
      'overallExperience',
      'easeOfUse',
      'uiDesign',
      'featureUsefulness',
      'recommendParkEase',
    ]);
  });

  it('accepts a complete survey with no suggestions', () => {
    expect(validateFeedbackSurvey({ ...surveyValues, suggestions: '' })).toEqual({});
  });

  it('rejects suggestions over the column limit', () => {
    expect(
      validateFeedbackSurvey({ ...surveyValues, suggestions: 'x'.repeat(1001) }).suggestions,
    ).toBeTruthy();
  });

  it('requires the problem fields and a minimum description', () => {
    const empty = validateProblemReport(emptyProblemReport());
    expect(empty.problemCategory).toBeTruthy();
    expect(empty.severity).toBeTruthy();
    expect(empty.problemDescription).toBeTruthy();
    expect(empty.contactPermission).toBeTruthy();

    expect(
      validateProblemReport({ ...problemValues, problemDescription: 'Too short' }).problemDescription,
    ).toBeTruthy();

    expect(validateProblemReport(problemValues)).toEqual({});
  });
});

describe('sync result interpretation', () => {
  it('accepts only a confirmed row number', () => {
    expect(interpretSyncResult({ success: true, row: 42 })).toEqual({ synced: true, code: null });
  });

  it('treats success without a row as a failed copy', () => {
    expect(interpretSyncResult({ success: true })).toEqual({
      synced: false,
      code: 'not_confirmed',
    });
  });

  it('carries the script error code through', () => {
    expect(interpretSyncResult({ success: false, error: { code: 'headers_mismatch' } })).toEqual({
      synced: false,
      code: 'headers_mismatch',
    });
  });

  it('treats a missing response as a failed copy', () => {
    expect(interpretSyncResult(null)).toEqual({ synced: false, code: 'not_confirmed' });
  });
});
