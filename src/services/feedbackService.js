import { supabase, isSupabaseConfigured } from './supabaseClient';
import * as demo from './demo/demoStore';
import { mapFeedbackRow } from './mappers';
import { AppError, ERROR_CODES, toAppError } from '../lib/errors';
import { feedbackSchema, feedbackStatusSchema, parseWithSchema, uuidSchema } from '../lib/schemas';
import {
  buildFeedbackSheetPayload,
  buildProblemSheetPayload,
  feedbackSurveyPayload,
  problemReportPayload,
} from '../lib/feedbackSurvey';

/**
 * Feedback service.
 *
 * Two paths live here:
 *   * the original free-text feedback queue (public.feedback), unchanged;
 *   * the redesigned survey and problem report (migration 0012), which are saved
 *     in Supabase first and only then copied to Google Sheets through the
 *     deployed `sync-to-google-sheets` Edge Function.
 *
 * Supabase is the source of truth. A failed Sheets copy never deletes, rolls
 * back or disguises a saved submission; it only marks the copy as failed.
 */

const SHEETS_FUNCTION = 'sync-to-google-sheets';
const PREVIEW_SUBMIT_MESSAGE =
  'Submitting feedback needs the ParkEase database. Add your Supabase URL and publishable key to .env.';

export async function submitFeedback(payload, profile) {
  if (!isSupabaseConfigured) {
    return demo.createFeedback(payload, profile);
  }

  const parsed = parseWithSchema(feedbackSchema, {
    category: payload.category,
    subject: payload.subject,
    message: payload.message,
    parkingLocationId: payload.parkingLocationId || '',
    contactOk: Boolean(payload.contactOk),
  });

  if (!parsed.success) {
    throw new AppError('Please check the information you entered.', {
      code: ERROR_CODES.validation,
      fieldErrors: parsed.fieldErrors,
    });
  }

  try {
    const { data, error } = await supabase.rpc('submit_feedback', {
      p_category: parsed.data.category,
      p_subject: parsed.data.subject,
      p_message: parsed.data.message,
      p_parking_location_id: parsed.data.parkingLocationId || null,
      p_contact_ok: parsed.data.contactOk,
    });
    if (error) throw toAppError(error);
    return mapFeedbackRow(data);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function listFeedback() {
  if (!isSupabaseConfigured) return demo.listFeedback();

  try {
    const { data, error } = await supabase
      .from('feedback')
      .select('*, profiles(full_name, email), parking_locations(name)')
      .order('created_at', { ascending: false });

    if (error) throw toAppError(error);
    return (data || []).map(mapFeedbackRow);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function listMyFeedback(userId) {
  if (!isSupabaseConfigured) {
    return demo.listFeedback().filter((item) => item.user_id === userId && !item.is_sample);
  }

  try {
    const { data, error } = await supabase
      .from('feedback')
      .select('*, parking_locations(name)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw toAppError(error);
    return (data || []).map(mapFeedbackRow);
  } catch (error) {
    throw toAppError(error);
  }
}

export async function updateFeedbackStatus(id, status) {
  if (!isSupabaseConfigured) return demo.updateFeedbackStatus(id, status);

  const idCheck = uuidSchema.safeParse(id);
  if (!idCheck.success) {
    throw new AppError('That feedback item could not be found.', { code: ERROR_CODES.notFound });
  }

  const parsed = parseWithSchema(feedbackStatusSchema, { status });
  if (!parsed.success) {
    throw new AppError('Please choose a valid status.', { code: ERROR_CODES.validation });
  }

  try {
    const { data, error } = await supabase.rpc('admin_update_feedback_status', {
      p_id: id,
      p_status: parsed.data.status,
    });
    if (error) throw toAppError(error);

    const { data: enriched, error: readError } = await supabase
      .from('feedback')
      .select('*, profiles(full_name, email), parking_locations(name)')
      .eq('id', id)
      .maybeSingle();

    if (readError) return mapFeedbackRow(data);
    return mapFeedbackRow(enriched || data);
  } catch (error) {
    throw toAppError(error);
  }
}

// ---------------------------------------------------------------------------
// Google Sheets copy
// ---------------------------------------------------------------------------

/**
 * Tell the database how the secondary copy went. Best-effort: a failure here
 * must not change what the student sees or un-save the submission.
 */
async function recordSheetSync(kind, id, status, message = null) {
  try {
    await supabase.rpc('mark_sheet_sync', {
      p_kind: kind,
      p_id: id,
      p_status: status,
      p_error: message,
    });
  } catch {
    // The submission itself is already safe; the attempt record is secondary.
  }
}

/**
 * Invoke the deployed Edge Function exactly once for a newly created row.
 *
 * Idempotency: this is only called when the SQL function reports created: true.
 * A retried form submission returns created: false and never reaches here, so a
 * double click or a network retry cannot add a second sheet row. There is no
 * automatic retry either — a failed copy is recorded for an administrator
 * instead of being resent blindly.
 */
async function copyToGoogleSheets({ action, data, kind, id }) {
  if (!isSupabaseConfigured || !supabase) {
    return { sheetsSynced: false, sheetsSyncStatus: 'skipped' };
  }

  try {
    const { error } = await supabase.functions.invoke(SHEETS_FUNCTION, {
      body: { action, data },
    });

    if (error) {
      await recordSheetSync(kind, id, 'failed', 'The spreadsheet copy was not confirmed.');
      return { sheetsSynced: false, sheetsSyncStatus: 'failed' };
    }

    await recordSheetSync(kind, id, 'synced');
    return { sheetsSynced: true, sheetsSyncStatus: 'synced' };
  } catch {
    await recordSheetSync(kind, id, 'failed', 'The spreadsheet copy could not be reached.');
    return { sheetsSynced: false, sheetsSyncStatus: 'failed' };
  }
}

/**
 * Save the feedback survey, then copy it to the Give Feedback tab.
 * @returns {Promise<{id: string, created: boolean, sheetsSynced: boolean, sheetsSyncStatus: string}>}
 */
export async function submitFeedbackSurvey({ values, profile, submissionKey }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new AppError(PREVIEW_SUBMIT_MESSAGE, { code: ERROR_CODES.unknown });
  }

  try {
    const { data, error } = await supabase.rpc('submit_feedback_survey', {
      p_payload: feedbackSurveyPayload(values),
      p_submission_key: submissionKey,
    });
    if (error) throw toAppError(error);

    const created = Boolean(data?.created);

    if (!created) {
      // A repeat of a submission that is already saved (and already copied).
      return {
        id: data?.id,
        created: false,
        sheetsSynced: data?.sheetsSyncStatus === 'synced',
        sheetsSyncStatus: data?.sheetsSyncStatus || 'pending',
      };
    }

    const copy = await copyToGoogleSheets({
      action: 'feedback',
      data: buildFeedbackSheetPayload(profile, values),
      kind: 'feedback',
      id: data.id,
    });

    return { id: data.id, created: true, ...copy };
  } catch (error) {
    throw toAppError(error);
  }
}

/**
 * Save a problem report, then copy it to the Raise a Problem tab.
 * @returns {Promise<{id: string, created: boolean, sheetsSynced: boolean, sheetsSyncStatus: string}>}
 */
export async function submitProblemReport({ values, profile, submissionKey }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new AppError(PREVIEW_SUBMIT_MESSAGE, { code: ERROR_CODES.unknown });
  }

  try {
    const { data, error } = await supabase.rpc('submit_problem_report', {
      p_payload: problemReportPayload(values),
      p_submission_key: submissionKey,
    });
    if (error) throw toAppError(error);

    const created = Boolean(data?.created);

    if (!created) {
      return {
        id: data?.id,
        created: false,
        sheetsSynced: data?.sheetsSyncStatus === 'synced',
        sheetsSyncStatus: data?.sheetsSyncStatus || 'pending',
      };
    }

    const copy = await copyToGoogleSheets({
      action: 'problem',
      data: buildProblemSheetPayload(profile, values),
      kind: 'problem',
      id: data.id,
    });

    return { id: data.id, created: true, ...copy };
  } catch (error) {
    throw toAppError(error);
  }
}

/**
 * The student's own submissions of both kinds, newest first.
 * Reads through RLS (own rows only) — no table write is granted to the client.
 */
export async function listMySubmissions(userId, limit = 12) {
  if (!isSupabaseConfigured || !supabase || !userId) return [];

  const bounded = Math.max(1, Math.min(Number(limit) || 12, 30));

  try {
    const [surveys, problems] = await Promise.all([
      supabase
        .from('feedback_surveys')
        .select('id, overall_experience, recommend_parkease, status, sheets_sync_status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(bounded),
      supabase
        .from('problem_reports')
        .select('id, problem_category, severity, status, sheets_sync_status, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(bounded),
    ]);

    if (surveys.error) throw toAppError(surveys.error);
    if (problems.error) throw toAppError(problems.error);

    const merged = [
      ...(surveys.data || []).map((row) => ({
        id: row.id,
        kind: 'feedback',
        title: 'Feedback survey',
        detail: `Overall: ${row.overall_experience}`,
        status: row.status,
        sheetsSynced: row.sheets_sync_status === 'synced',
        createdAt: row.created_at,
      })),
      ...(problems.data || []).map((row) => ({
        id: row.id,
        kind: 'problem',
        title: row.problem_category,
        detail: `Severity: ${row.severity}`,
        status: row.status,
        sheetsSynced: row.sheets_sync_status === 'synced',
        createdAt: row.created_at,
      })),
    ];

    return merged
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, bounded);
  } catch (error) {
    throw toAppError(error);
  }
}
