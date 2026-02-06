// Rejection Queue API
import { NextRequest, NextResponse } from 'next/server';
import {
  rejectionQueueQueries,
  rejectionStatsQueries,
} from '@/lib/db';

interface Rejection {
  id: number;
  patient_id: number;
  first_name: string;
  last_name: string;
  consumer_id: string;
  batch_number: string;
  error_source: string;
  error_category: string;
  error_field: string;
  error_segment: string;
  error_description: string;
  current_value: string | null;
  valid_values_json: string | null;
  suggested_fix: string | null;
  status: string;
  priority: number;
  created_at: string;
  days_old: number;
}

// GET /api/rejections - List rejections with filters
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get('status');
    const category = searchParams.get('category');
    const batchId = searchParams.get('batch');
    const patientId = searchParams.get('patient');
    const errorSource = searchParams.get('error_source'); // 'preflight', 'state_nak', or 'all'
    const summary = searchParams.get('summary') === 'true';

    // Return summary stats only
    if (summary) {
      const [summaryData, categoryBreakdown, fieldBreakdown, errorSourceBreakdown] = await Promise.all([
        rejectionStatsQueries.getSummary() as Promise<{
          total: number;
          pending: number;
          in_progress: number;
          fixed: number;
          dismissed: number;
        } | null>,
        rejectionStatsQueries.getCategoryBreakdown() as Promise<{
          error_category: string;
          total: number;
          pending: number;
        }[]>,
        rejectionStatsQueries.getFieldBreakdown() as Promise<{
          error_field: string;
          error_segment: string;
          total: number;
          pending: number;
        }[]>,
        rejectionStatsQueries.getErrorSourceBreakdown() as Promise<{
          error_source: string;
          total: number;
          pending: number;
        }[]>,
      ]);

      return NextResponse.json({
        success: true,
        data: {
          summary: summaryData,
          byCategory: categoryBreakdown,
          byField: fieldBreakdown,
          byErrorSource: errorSourceBreakdown,
        },
      });
    }

    let rejections: Rejection[] = [];

    if (patientId) {
      rejections = await rejectionQueueQueries.getByPatientId(patientId) as Rejection[];
    } else if (batchId) {
      rejections = await rejectionQueueQueries.getByBatchId(batchId) as Rejection[];
    } else if (errorSource && errorSource !== 'all') {
      // Filter by error_source (preflight or state_nak)
      rejections = await rejectionQueueQueries.getByErrorSource(errorSource) as Rejection[];
    } else if (category) {
      rejections = await rejectionQueueQueries.getByCategory(category) as Rejection[];
    } else if (status) {
      rejections = await rejectionQueueQueries.getByStatus(status) as Rejection[];
    } else if (errorSource === 'all') {
      // Get all rejections when error_source=all
      rejections = await rejectionQueueQueries.getAll() as Rejection[];
    } else {
      rejections = await rejectionQueueQueries.getPending() as Rejection[];
    }

    // Parse JSON fields
    const processedRejections = rejections.map(r => ({
      ...r,
      valid_values: r.valid_values_json ? JSON.parse(r.valid_values_json) : null,
    }));

    return NextResponse.json({
      success: true,
      data: processedRejections,
      total: processedRejections.length,
    });
  } catch (error) {
    console.error('Error fetching rejections:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch rejections' },
      { status: 500 }
    );
  }
}

// POST /api/rejections - Create a new rejection (usually done by ACK processing)
export async function POST(request: NextRequest) {
  try {
    const data = await request.json();

    // Validate required fields
    if (!data.batch_id || !data.error_source || !data.error_category || !data.error_description) {
      return NextResponse.json(
        { success: false, error: 'batch_id, error_source, error_category, and error_description are required' },
        { status: 400 }
      );
    }

    // Determine priority based on error category
    let priority = 0;
    if (data.error_category === 'fatal' || data.error_category === 'invalid_code') {
      priority = 2; // High priority
    } else if (data.error_category === 'missing_field') {
      priority = 1; // Medium priority
    }

    const result = await rejectionQueueQueries.insert({
      message_id: data.message_id || null,
      batch_id: data.batch_id,
      patient_id: data.patient_id || null,
      visit_id: data.visit_id || null,
      error_source: data.error_source,
      error_category: data.error_category,
      error_code: data.error_code || null,
      error_field: data.error_field || null,
      error_segment: data.error_segment || null,
      error_description: data.error_description,
      current_value: data.current_value || null,
      valid_values_json: data.valid_values ? JSON.stringify(data.valid_values) : null,
      suggested_fix: data.suggested_fix || null,
      fix_type: data.fix_type || null,
      status: 'pending',
      priority: data.priority || priority,
    });

    return NextResponse.json({
      success: true,
      data: { id: result?.id },
      message: 'Rejection created successfully',
    });
  } catch (error) {
    console.error('Error creating rejection:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to create rejection' },
      { status: 500 }
    );
  }
}

// PUT /api/rejections - Update rejection status, apply fix, etc.
export async function PUT(request: NextRequest) {
  try {
    const data = await request.json();

    if (!data.id) {
      return NextResponse.json(
        { success: false, error: 'Rejection ID is required' },
        { status: 400 }
      );
    }

    // Check if rejection exists
    const existing = await rejectionQueueQueries.getById(data.id);
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Rejection not found' },
        { status: 404 }
      );
    }

    // Handle different update actions
    if (data.action === 'fix') {
      // Apply a fix
      if (!data.fixed_value) {
        return NextResponse.json(
          { success: false, error: 'fixed_value is required when applying a fix' },
          { status: 400 }
        );
      }

      await rejectionQueueQueries.markFixed({
        id: data.id,
        fixed_value: data.fixed_value,
        fixed_by: data.fixed_by || 'system',
      });

      // TODO: Apply the fix to the actual patient/visit record
      // This would update the underlying data based on error_field

      return NextResponse.json({
        success: true,
        message: 'Fix applied successfully',
      });
    }

    if (data.action === 'dismiss') {
      await rejectionQueueQueries.markDismissed({
        id: data.id,
        dismissed_reason: data.dismissed_reason || 'No reason provided',
        dismissed_by: data.dismissed_by || 'system',
      });

      return NextResponse.json({
        success: true,
        message: 'Rejection dismissed',
      });
    }

    if (data.action === 'assign') {
      await rejectionQueueQueries.assignTo({
        id: data.id,
        assigned_to: data.assigned_to,
      });

      return NextResponse.json({
        success: true,
        message: 'Rejection assigned',
      });
    }

    if (data.action === 'note') {
      await rejectionQueueQueries.addNote({
        id: data.id,
        notes: data.notes,
      });

      return NextResponse.json({
        success: true,
        message: 'Note added',
      });
    }

    // Generic status update
    if (data.status) {
      await rejectionQueueQueries.updateStatus(data.id, data.status);

      return NextResponse.json({
        success: true,
        message: 'Status updated',
      });
    }

    return NextResponse.json(
      { success: false, error: 'No valid action specified' },
      { status: 400 }
    );
  } catch (error) {
    console.error('Error updating rejection:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to update rejection' },
      { status: 500 }
    );
  }
}
