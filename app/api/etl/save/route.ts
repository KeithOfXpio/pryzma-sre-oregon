/**
 * POST /api/etl/save
 * Simulates saving changes in NextGen EHR
 * Updates patient record and creates change_log entry with appropriate message type
 */

import { NextResponse } from 'next/server';
import { query, execute } from '@/lib/db';

interface SaveRequest {
  patientId: number;
  visitId?: number;
  changes: Record<string, string>;
}

export async function POST(request: Request) {
  try {
    const body: SaveRequest = await request.json();
    const { patientId, visitId, changes } = body;

    if (!patientId) {
      return NextResponse.json(
        { error: 'Patient ID is required' },
        { status: 400 }
      );
    }

    // Build UPDATE query for patient fields
    const allowedFields = [
      'first_name', 'last_name', 'middle_name', 'phone',
      'street_address', 'city', 'state', 'zip_code', 'gender_code'
    ];

    const updateFields: string[] = [];
    const values: (string | number)[] = [];
    let paramIndex = 1;

    for (const [field, value] of Object.entries(changes)) {
      if (allowedFields.includes(field)) {
        updateFields.push(`${field} = $${paramIndex}`);
        values.push(value);
        paramIndex++;
      }
    }

    // Always update the updated_at timestamp
    updateFields.push(`updated_at = NOW()`);

    if (updateFields.length > 1) {
      values.push(patientId);
      await execute(
        `UPDATE patients SET ${updateFields.join(', ')} WHERE id = $${paramIndex}`,
        values
      );
    }

    // Determine message type based on visit status
    let messageType = 'A08'; // Default to update

    if (visitId) {
      // Check the visit's submission history
      const visitResult = await query(
        `SELECT last_submitted_type, discharge_date FROM patient_visits WHERE id = $1`,
        [visitId]
      );

      if (visitResult.length > 0) {
        const visit = visitResult[0];

        if (!visit.last_submitted_type) {
          // Never submitted - this is an admission
          messageType = 'A01';
        } else if (visit.discharge_date && visit.last_submitted_type !== 'A03') {
          // Has discharge date but A03 not sent yet
          messageType = 'A03';
        } else {
          // Already submitted, this is an update
          messageType = 'A08';
        }
      }
    } else {
      // No visit - check if patient has ever been submitted
      const checkResult = await query(
        `SELECT v.last_submitted_type
         FROM patient_visits v
         WHERE v.patient_id = $1
         ORDER BY v.id DESC
         LIMIT 1`,
        [patientId]
      );

      if (checkResult.length === 0 || !checkResult[0].last_submitted_type) {
        messageType = 'A01';
      }
    }

    // Create change_log entry
    await execute(
      `INSERT INTO change_log (table_name, record_id, patient_id, operation, message_type, source_modified_at, processed)
       VALUES ($1, $2, $3, $4, $5, NOW(), FALSE)`,
      ['patients', patientId, patientId, 'UPDATE', messageType]
    );

    // Get field names that were changed for the message
    const changedFields = Object.keys(changes).filter(f => allowedFields.includes(f));

    return NextResponse.json({
      success: true,
      message: `Changes saved! ETL detected ${changedFields.length} field(s) modified: ${changedFields.join(', ')}`,
      messageType,
      patientId,
      changedFields,
    });
  } catch (error) {
    console.error('Save error:', error);
    return NextResponse.json(
      { error: 'Failed to save changes', details: String(error) },
      { status: 500 }
    );
  }
}
