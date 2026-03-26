// Pending Hold Queue API
// GET  /api/pending         — List held messages with filters + summary counts
// POST /api/pending         — Actions: release, release_group, extend, flag
//
// All operations require customer_id (from query param or request body).
// This follows the same pattern as /api/rejections.

import { NextRequest, NextResponse } from 'next/server';
import { holdQueueQueries, pipelineLockQueries } from '@/lib/db';

// ── GET /api/pending ──
// Returns held messages for the Pending UI table + summary counts for the header.
//
// Query params:
//   customer_id (required)  — from useRole() context
//   status                  — holding, awaiting_document, flagged_for_review, manually_released, auto_released
//   message_type            — A01, A03, A05, A08
//   date_from / date_to     — service date range (YYYY-MM-DD)
//   expiring_within_days    — 0 (today), 2, 7
//   validation              — passed, failed
//   document_gate           — locked, pending
//   search                  — text search across patient name, consumer ID, message control ID
//   limit / offset          — pagination (defaults: 50 / 0)

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const customerIdParam = params.get('customer_id');

    if (!customerIdParam) {
      return NextResponse.json(
        { error: 'customer_id is required' },
        { status: 400 }
      );
    }

    const customerId = parseInt(customerIdParam, 10);
    if (isNaN(customerId)) {
      return NextResponse.json(
        { error: 'customer_id must be a number' },
        { status: 400 }
      );
    }

    // Check for conflicting pipeline locks (table may not exist yet)
    let lockWarning: string | null = null;
    try {
      const activeLocks = await pipelineLockQueries.isLocked(customerId);
      lockWarning = activeLocks
        ? `Pipeline activity in progress: ${activeLocks.map(l => l.lock_name).join(', ')}. Data may be changing.`
        : null;
    } catch {
      // pipeline_locks table may not exist yet — not an error
    }

    // Build filters from query params
    const filters = {
      customer_id: customerId,
      hold_status: params.get('status') || undefined,
      message_type: params.get('message_type') || undefined,
      date_from: params.get('date_from') || undefined,
      date_to: params.get('date_to') || undefined,
      hold_expiring_within_days: params.has('expiring_within_days')
        ? parseInt(params.get('expiring_within_days')!, 10)
        : undefined,
      validation_status: params.get('validation') || undefined,
      document_gate: params.get('document_gate') || undefined,
      search: params.get('search') || undefined,
      limit: params.has('limit') ? parseInt(params.get('limit')!, 10) : 50,
      offset: params.has('offset') ? parseInt(params.get('offset')!, 10) : 0,
    };

    // Fetch records and summary in parallel (tables may not exist yet)
    let listing: { records: any[]; total: number; limit: number; offset: number } = { records: [], total: 0, limit: filters.limit, offset: filters.offset };
    let summaryCounts: Record<string, number> = {};
    let totalActive = 0;

    try {
      const [listResult, summaryResult] = await Promise.all([
        holdQueueQueries.listPending(filters),
        holdQueueQueries.getSummary(customerId),
      ]);
      listing = listResult;
      for (const row of summaryResult) {
        summaryCounts[row.hold_status] = parseInt(row.count, 10);
        totalActive += parseInt(row.count, 10);
      }
    } catch {
      // submission_hold_queue table may not exist yet — return empty results
    }

    // Map raw DB rows to UI-friendly shape
    const MESSAGE_TYPE_LABELS: Record<string, string> = {
      A01: 'Admit', A03: 'Discharge', A05: 'Pre-Admit', A08: 'Update',
    };
    const mappedRecords = listing.records.map((r: any) => ({
      ...r,
      patient_name: `${r.last_name || ''}, ${r.first_name || ''}`.trim().replace(/^,\s*/, ''),
      message_type_label: MESSAGE_TYPE_LABELS[r.message_type] || r.message_type,
      validation_status: r.validation_passed ? 'passed' : 'failed',
      /* document_gate — derived field, not stored in DB.
       * Computed from two real columns:
       *   document_locked_at (timestamp) present -> 'present'  (supporting doc attached)
       *   document_required (bool) true but not locked -> 'pending' (awaiting upload)
       *   document_required false -> 'not_required' */
      document_gate: r.document_locked_at ? 'present' : (r.document_required ? 'pending' : 'not_required'),
    }));

    return NextResponse.json({
      records: mappedRecords,
      total: listing.total,
      limit: listing.limit,
      offset: listing.offset,
      summary: {
        ...summaryCounts,
        total_active: totalActive,
      },
      lock_warning: lockWarning,
    });

  } catch (error: any) {
    console.error('GET /api/pending error:', error?.message || error);

    // If the database is unreachable, return empty results instead of a 500
    // so the UI can render its "no data" empty state
    const isDbError = error?.code === 'ECONNREFUSED' || error?.code === 'ETIMEDOUT'
      || error?.message?.includes('connect') || error?.message?.includes('ECONNREFUSED')
      || error?.message?.includes('does not exist') || error?.code === '42P01';

    if (isDbError) {
      return NextResponse.json({
        records: [],
        total: 0,
        limit: 50,
        offset: 0,
        summary: { holding: 0, awaiting_document: 0, flagged_for_review: 0, total_active: 0 },
        lock_warning: null,
        db_unavailable: true,
      });
    }

    return NextResponse.json(
      { error: 'Failed to fetch pending records' },
      { status: 500 }
    );
  }
}

// ── POST /api/pending ──
// Performs actions on held messages.
//
// Request body:
//   action (required)       — 'release', 'release_group', 'extend', 'flag'
//   id                      — hold queue ID (required for release, extend, flag)
//   customer_id (required)  — for lock checking and group release
//   user                    — username performing the action (defaults to 'admin')
//
// Action-specific fields:
//   release:        { action: 'release', id, customer_id }
//   release_group:  { action: 'release_group', patient_id, record_date, customer_id }
//   extend:         { action: 'extend', id, customer_id, days }
//   flag:           { action: 'flag', id, customer_id, reason }

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, id, customer_id, user = 'admin' } = body;

    if (!action) {
      return NextResponse.json(
        { error: 'action is required (release, release_group, extend, flag)' },
        { status: 400 }
      );
    }

    if (!customer_id) {
      return NextResponse.json(
        { error: 'customer_id is required' },
        { status: 400 }
      );
    }

    // Check for conflicting pipeline locks — block actions during submission
    const activeLocks = await pipelineLockQueries.isLocked(customer_id);
    if (activeLocks) {
      return NextResponse.json(
        {
          error: 'Pipeline activity in progress — actions are temporarily blocked.',
          locks: activeLocks.map(l => ({
            lock_name: l.lock_name,
            locked_by: l.locked_by,
            expires_at: l.expires_at,
          })),
        },
        { status: 409 }
      );
    }

    switch (action) {
      case 'release': {
        if (!id) {
          return NextResponse.json({ error: 'id is required for release' }, { status: 400 });
        }
        const result = await holdQueueQueries.release(id, user);
        if (result.rowCount === 0) {
          return NextResponse.json(
            { error: 'Record not found or not in a releasable state' },
            { status: 404 }
          );
        }
        return NextResponse.json({
          success: true,
          action: 'release',
          id,
          message: 'Message released. It will be included in the next submission batch.',
        });
      }

      case 'release_group': {
        const { patient_id, record_date } = body;
        if (!patient_id || !record_date) {
          return NextResponse.json(
            { error: 'patient_id and record_date are required for release_group' },
            { status: 400 }
          );
        }
        const result = await holdQueueQueries.releaseGroup(patient_id, record_date, customer_id, user);
        return NextResponse.json({
          success: true,
          action: 'release_group',
          patient_id,
          record_date,
          released_count: result.rowCount || 0,
          message: `${result.rowCount || 0} message(s) released for patient on ${record_date}.`,
        });
      }

      case 'extend': {
        const { days } = body;
        if (!id) {
          return NextResponse.json({ error: 'id is required for extend' }, { status: 400 });
        }
        if (!days || days < 1 || days > 30) {
          return NextResponse.json(
            { error: 'days is required (1-30)' },
            { status: 400 }
          );
        }
        const result = await holdQueueQueries.extend(id, days, user);
        if (result.rowCount === 0) {
          return NextResponse.json(
            { error: 'Record not found or not in an extendable state' },
            { status: 404 }
          );
        }
        return NextResponse.json({
          success: true,
          action: 'extend',
          id,
          days,
          message: `Hold extended by ${days} day(s). Timer restarted from now.`,
        });
      }

      case 'flag': {
        const { reason } = body;
        if (!id) {
          return NextResponse.json({ error: 'id is required for flag' }, { status: 400 });
        }
        if (!reason || reason.trim().length === 0) {
          return NextResponse.json(
            { error: 'reason is required when flagging for review' },
            { status: 400 }
          );
        }
        const result = await holdQueueQueries.flag(id, reason.trim(), user);
        if (result.rowCount === 0) {
          return NextResponse.json(
            { error: 'Record not found or not in a flaggable state' },
            { status: 404 }
          );
        }
        return NextResponse.json({
          success: true,
          action: 'flag',
          id,
          reason: reason.trim(),
          message: 'Message flagged for review. A rejection entry will be routed to NextGen.',
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}. Valid actions: release, release_group, extend, flag` },
          { status: 400 }
        );
    }

  } catch (error) {
    console.error('POST /api/pending error:', error);
    return NextResponse.json(
      { error: 'Failed to perform action' },
      { status: 500 }
    );
  }
}
