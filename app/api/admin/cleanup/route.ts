// POST /api/admin/cleanup
// Bulk operations for clearing test data
// Actions: clear_submitted, clear_all, accept_all

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'accept_all_submitted') {
      // Mark all 'submitted' records as 'accepted'
      const result = await query(
        `UPDATE client_profiles SET submission_status = 'accepted', last_submission_result = 'AA', updated_at = NOW() WHERE submission_status = 'submitted' RETURNING id`
      );
      return NextResponse.json({ status: 'ok', updated: result.rowCount });
    }

    if (action === 'reset_all_pending') {
      // Reset everything back to pending
      const result = await query(
        `UPDATE client_profiles SET submission_status = 'pending', last_submission_result = NULL, last_batch_id = NULL, updated_at = NOW() RETURNING id`
      );
      return NextResponse.json({ status: 'ok', updated: result.rowCount });
    }

    if (action === 'delete_test_clients') {
      // Delete all client_profiles and related data (nuclear option for clean demo)
      await query('DELETE FROM rejection_queue');
      await query('DELETE FROM behavioral_health_data');
      await query('DELETE FROM addiction_details');
      await query('DELETE FROM mental_health_crises');
      await query('DELETE FROM client_profiles');
      await query('DELETE FROM batches');
      return NextResponse.json({ status: 'ok', message: 'All test data cleared' });
    }

    return NextResponse.json({ error: 'Unknown action. Use: accept_all_submitted, reset_all_pending, delete_test_clients' }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
