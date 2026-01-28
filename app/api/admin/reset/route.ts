/**
 * POST /api/admin/reset
 * Resets the database by clearing all test data
 * Also clears generated HL7 files from output directory
 */

import { NextResponse } from 'next/server';
import { execute } from '@/lib/db';
import { unlink, readdir } from 'fs/promises';
import { join } from 'path';

export async function POST() {
  try {
    const results = {
      tables: [] as string[],
      filesDeleted: 0,
      errors: [] as string[],
    };

    // Clear tables in order (respect foreign keys)
    const tablesToClear = [
      'hl7_ack_responses',
      'batch_records',
      'batches',
      'diagnoses',
      'insurances',
      'zaa_segments',
      'patient_visits',
      'patients',
    ];

    for (const table of tablesToClear) {
      try {
        await execute(`DELETE FROM ${table}`);
        results.tables.push(table);
      } catch (err) {
        // Table might not exist, that's ok
        results.errors.push(`Table ${table}: ${err}`);
      }
    }

    // Reset sequences
    const sequences = [
      'patients_id_seq',
      'patient_visits_id_seq',
      'zaa_segments_id_seq',
      'diagnoses_id_seq',
      'insurances_id_seq',
      'batches_id_seq',
      'batch_records_id_seq',
      'hl7_ack_responses_id_seq',
    ];

    for (const seq of sequences) {
      try {
        await execute(`ALTER SEQUENCE ${seq} RESTART WITH 1`);
      } catch {
        // Sequence might not exist
      }
    }

    // Clear output directory (HL7 files)
    try {
      const outputDir = join(process.cwd(), 'output');
      const files = await readdir(outputDir);
      for (const file of files) {
        if (file.endsWith('.hl7') || file.endsWith('.txt')) {
          await unlink(join(outputDir, file));
          results.filesDeleted++;
        }
      }
    } catch {
      // Output directory might not exist, that's ok
    }

    return NextResponse.json({
      success: true,
      message: 'Database and output files reset successfully',
      results,
    });

  } catch (error) {
    console.error('Reset error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to reset data', details: String(error) },
      { status: 500 }
    );
  }
}
