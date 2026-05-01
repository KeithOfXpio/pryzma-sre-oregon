/* reset_vides_for_testing.sql
   Purpose: Reset VIDES assessment rows to 'unprocessed' so the pipeline
            page has data to work with on the next run.

   When to run: After a pipeline run has advanced assessment records to
                'submitted', run this to restore them for re-testing.

   Safe to run repeatedly. Only affects vides_*_assessments tables.
   Does NOT affect patients, batches, or any ADT tables.
*/

UPDATE vides_adult_assessments
SET    status       = 'unprocessed',
       batch_id     = NULL,
       submitted_at = NULL,
       updated_at   = NOW()
WHERE  status <> 'unprocessed';

UPDATE vides_child_assessments
SET    status       = 'unprocessed',
       batch_id     = NULL,
       submitted_at = NULL,
       updated_at   = NOW()
WHERE  status <> 'unprocessed';

UPDATE vides_infant_assessments
SET    status       = 'unprocessed',
       batch_id     = NULL,
       submitted_at = NULL,
       updated_at   = NOW()
WHERE  status <> 'unprocessed';

/* Verify */
SELECT 'vides_adult_assessments'  AS assessment_table, status, COUNT(*) AS row_count FROM vides_adult_assessments  GROUP BY status
UNION ALL
SELECT 'vides_child_assessments'  AS assessment_table, status, COUNT(*) AS row_count FROM vides_child_assessments  GROUP BY status
UNION ALL
SELECT 'vides_infant_assessments' AS assessment_table, status, COUNT(*) AS row_count FROM vides_infant_assessments GROUP BY status
ORDER BY assessment_table, status;
