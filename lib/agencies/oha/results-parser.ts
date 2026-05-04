// ROADS Results XML Parser
// OHA returns results.xml via SFTP after file processing.
//
// Actual XML format (from MOTS/ROADS EDI spec Appendix A):
//
// STATUS results:
//   <status>
//     <header>
//       <original_batch_number>112479</original_batch_number>
//       <original_batch_submission_date>20140801</original_batch_submission_date>
//       <date_file_processed>20140801</date_file_processed>
//       <facilityID>000777777</facilityID>
//       <total_number_of_records_submitted/>
//       <process_status>passed with errors</process_status>
//       <failure_reason/>
//     </header>
//     <error>
//       <facilityID>000777777</facilityID>
//       <transactionID>000001</transactionID>
//       <client_last_name_at_birth>LUKE</client_last_name_at_birth>
//       <client_DOB>19621009</client_DOB>
//       <clientID>ABD123</clientID>
//       <error_detail><MOTS_Status><CPD/><BHD><FieldName>error message</FieldName></BHD>...</MOTS_Status></error_detail>
//     </error>
//     <trailer>
//       <number_of_successful_transactions>1</number_of_successful_transactions>
//       <number_of_unsuccessful_transactions>8</number_of_unsuccessful_transactions>
//     </trailer>
//   </status>
//
// SERVICE results use <service> root with <MOTS_Service><SRV> instead of <MOTS_Status>.
// ROADS v2 may use <ROADS_Status>/<ROADS_Service> — will be confirmed during certification.

export interface TransactionResult {
  facilityId: string;
  transactionId: string;
  clientLastNameAtBirth: string;
  clientDOB: string;
  clientId: string;
  status: 'accepted' | 'rejected';
  errors: ResultError[];
}

export interface ResultError {
  segment: string;       // CPD, BHD, ADD, MCD, INS, SRV, etc.
  fieldName: string;     // The field within the segment
  errorMessage: string;  // Human-readable error description
}

export interface FileResult {
  fileType: 'status' | 'service';
  batchNumber: string;
  submissionDate: string;
  processedDate: string;
  facilityId: string;
  processStatus: string;          // 'passed', 'failed', 'passed with errors'
  failureReason: string;          // File-level rejection reason
  successfulTransactions: number;
  unsuccessfulTransactions: number;
  transactions: TransactionResult[];
}

/**
 * Parse a ROADS/MOTS results.xml string into structured data.
 */
export function parseResultsXml(xmlContent: string): FileResult {
  // Determine file type from root element
  const isService = xmlContent.includes('<service>');
  const fileType: 'status' | 'service' = isService ? 'service' : 'status';

  // Parse header
  const result: FileResult = {
    fileType,
    batchNumber: extractTag(xmlContent, 'original_batch_number') || '',
    submissionDate: extractTag(xmlContent, 'original_batch_submission_date') || '',
    processedDate: extractTag(xmlContent, 'date_file_processed') || '',
    facilityId: extractTagFirst(xmlContent, 'facilityID') || '',
    processStatus: extractTag(xmlContent, 'process_status') || '',
    failureReason: extractTag(xmlContent, 'failure_reason') || '',
    successfulTransactions: 0,
    unsuccessfulTransactions: 0,
    transactions: [],
  };

  // Parse trailer counts
  const successCount = extractTag(xmlContent, 'number_of_successful_transactions');
  const failCount = extractTag(xmlContent, 'number_of_unsuccessful_transactions');
  result.successfulTransactions = parseInt(successCount || '0');
  result.unsuccessfulTransactions = parseInt(failCount || '0');

  // Parse error blocks — each <error>...</error> is one rejected transaction
  const errorBlocks = xmlContent.match(/<error>([\s\S]*?)<\/error>/g);
  if (errorBlocks) {
    for (const errorBlock of errorBlocks) {
      const tx: TransactionResult = {
        facilityId: extractTag(errorBlock, 'facilityID') || '',
        transactionId: extractTag(errorBlock, 'transactionID') ||
                       extractTag(errorBlock, 'transactionId') || '',
        clientLastNameAtBirth: extractTag(errorBlock, 'client_last_name_at_birth') ||
                               extractTag(errorBlock, 'clientLastNameAtBirth') || '',
        clientDOB: extractTag(errorBlock, 'client_DOB') ||
                   extractTag(errorBlock, 'clientDOB') || '',
        clientId: extractTag(errorBlock, 'clientID') || '',
        status: 'rejected',
        errors: [],
      };

      // Parse error_detail — can be structured XML or plain text
      const errorDetail = extractTag(errorBlock, 'error_detail') ||
                          extractTag(errorBlock, 'errorDetail') || '';

      if (errorDetail) {
        // Check if it's plain text (simple error message)
        if (!errorDetail.includes('<')) {
          tx.errors.push({
            segment: '',
            fieldName: '',
            errorMessage: errorDetail.trim(),
          });
        } else {
          // Structured XML: <MOTS_Status> or <ROADS_Status> or <MOTS_Service>
          // Segments appear as <CPD/> (empty = no errors) or <BHD><FieldName>msg</FieldName></BHD>
          const segments = ['CPD', 'BHD', 'ADD', 'MCD', 'MOB', 'INS', 'SSI', 'SSD', 'BRN', 'RLD', 'SRV', 'NMS'];

          for (const seg of segments) {
            // Match segment with content: <BHD><Field>msg</Field></BHD>
            const segMatch = errorDetail.match(
              new RegExp(`<${seg}>([\\s\\S]*?)</${seg}>`)
            );
            if (segMatch) {
              const segContent = segMatch[1];
              // Extract each field error within the segment
              const fieldErrors = segContent.match(/<(\w+)>([\s\S]*?)<\/\1>/g);
              if (fieldErrors) {
                for (const fe of fieldErrors) {
                  const feMatch = fe.match(/<(\w+)>([\s\S]*?)<\/\1>/);
                  if (feMatch) {
                    tx.errors.push({
                      segment: seg,
                      fieldName: feMatch[1],
                      errorMessage: feMatch[2].trim(),
                    });
                  }
                }
              }
            }
          }
        }
      }

      result.transactions.push(tx);
    }
  }

  return result;
}

/** Extract first occurrence of a tag value */
function extractTag(xml: string, tagName: string): string | null {
  const match = xml.match(new RegExp(`<${tagName}>([\\s\\S]*?)</${tagName}>`));
  return match ? match[1].trim() : null;
}

/** Extract first occurrence specifically from header (not from error blocks) */
function extractTagFirst(xml: string, tagName: string): string | null {
  const headerMatch = xml.match(/<header>([\s\S]*?)<\/header>/);
  if (headerMatch) {
    return extractTag(headerMatch[1], tagName);
  }
  return extractTag(xml, tagName);
}
