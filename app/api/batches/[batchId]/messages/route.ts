// Get HL7 messages for a batch with ACK/NAK responses
import { NextRequest, NextResponse } from 'next/server';
import { hl7MessageQueries, hl7AckQueries } from '@/lib/db';

interface Message {
  id: number;
  batch_id: number;
  patient_id: number | null;
  visit_id: number | null;
  message_control_id: string;
  message_type: string;
  status: string;
  validation_status: string;
  validation_errors_json: string | null;
  sent_at: string | null;
  ack_received_at: string | null;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  consumer_id: string | null;
}

interface AckResponse {
  id: number;
  message_id: number;
  ack_code: string;
  ack_type: string | null;
  error_code: string | null;
  error_segment: string | null;
  error_field: string | null;
  error_message: string | null;
  raw_ack: string | null;
  received_at: string;
  processed: number;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ batchId: string }> }
) {
  try {
    const { batchId } = await params;
    const batchIdNum = parseInt(batchId, 10);

    if (Number.isNaN(batchIdNum)) {
      return NextResponse.json(
        { success: false, error: 'Invalid batch ID' },
        { status: 400 }
      );
    }

    // Get all messages for this batch
    const messages = await hl7MessageQueries.getByBatchId(batchIdNum) as Message[];

    // Get ACK responses for each message
    const messagesWithAcks = await Promise.all(messages.map(async (message) => {
      const acks = await hl7AckQueries.getByMessageId(message.id) as AckResponse[];
      const latestAck = acks.length > 0 ? acks[0] : null;

      return {
        id: message.id,
        message_control_id: message.message_control_id,
        message_type: message.message_type,
        patient_name: message.first_name && message.last_name
          ? `${message.first_name} ${message.last_name}`
          : null,
        consumer_id: message.consumer_id,
        status: message.status,
        validation_status: message.validation_status,
        validation_errors: message.validation_errors_json
          ? (() => {
              try {
                return JSON.parse(message.validation_errors_json);
              } catch {
                console.error('Invalid validation_errors_json for message:', message.id);
                return null;
              }
            })()
          : null,
        sent_at: message.sent_at,
        ack_received_at: message.ack_received_at,
        created_at: message.created_at,
        ack: latestAck ? {
          ack_code: latestAck.ack_code,
          ack_type: latestAck.ack_type,
          error_code: latestAck.error_code,
          error_segment: latestAck.error_segment,
          error_field: latestAck.error_field,
          error_message: latestAck.error_message,
          received_at: latestAck.received_at,
        } : null,
      };
    }));

    // Calculate summary stats
    const summary = {
      total: messages.length,
      pending: messages.filter(m => m.status === 'pending').length,
      sent: messages.filter(m => m.status === 'sent').length,
      accepted: messages.filter(m => m.status === 'accepted').length,
      rejected: messages.filter(m => m.status === 'rejected').length,
    };

    return NextResponse.json({
      success: true,
      data: {
        messages: messagesWithAcks,
        summary,
      },
    });
  } catch (error) {
    console.error('Error fetching batch messages:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch batch messages' },
      { status: 500 }
    );
  }
}
