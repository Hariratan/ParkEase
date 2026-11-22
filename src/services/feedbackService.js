import { supabase, isSupabaseConfigured } from './supabaseClient';
import * as demo from './demo/demoStore';
import { mapFeedbackRow } from './mappers';
import { AppError, ERROR_CODES, toAppError } from '../lib/errors';
import { feedbackSchema, feedbackStatusSchema, parseWithSchema, uuidSchema } from '../lib/schemas';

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
