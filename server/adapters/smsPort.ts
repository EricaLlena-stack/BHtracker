import type { SmsMessageType } from '../../src/types/domain.ts';

export interface SmsDispatchRequest {
  studentId: string;
  to: string;
  type: SmsMessageType;
  message: string;
}

export interface SmsDispatchResult {
  deliveryStatus: 'Logged' | 'Sent' | 'Failed';
  provider: 'mock-outbox' | 'ph-sms-gateway';
  error?: string;
}

export interface SMSPort {
  sendSMS(req: SmsDispatchRequest, idToken?: string): Promise<SmsDispatchResult>;
}

export type OutboxWriter = (
  entry: {
    studentId: string;
    recipientMobile: string;
    type: SmsMessageType;
    message: string;
    deliveryStatus: 'Logged' | 'Sent' | 'Failed';
  },
  idToken?: string
) => Promise<void>;

/**
 * SMSPort implementation.
 * - Uses PH_SMS_GATEWAY_API_KEY + PH_SMS_GATEWAY_URL when configured.
 * - Otherwise logs to the in-app Test Outbox (Firestore smsOutbox) so MVP runs cleanly without paid SMS credits.
 * - Never throws on provider failure so expense saving is never blocked.
 */
export class PhilippineSMSAdapter implements SMSPort {
  private writeOutbox: OutboxWriter;

  constructor(writeOutbox: OutboxWriter) {
    this.writeOutbox = writeOutbox;
  }

  async sendSMS(req: SmsDispatchRequest, idToken?: string): Promise<SmsDispatchResult> {
    const apiKey = process.env.PH_SMS_GATEWAY_API_KEY?.trim();
    const gatewayUrl = process.env.PH_SMS_GATEWAY_URL?.trim();

    if (apiKey && gatewayUrl) {
      try {
        const res = await fetch(gatewayUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            apikey: apiKey,
            number: req.to,
            message: req.message,
          }),
        });
        if (!res.ok) {
          const text = await res.text().catch(() => '');
          const errMsg = `SMS gateway HTTP ${res.status}: ${text.slice(0, 120)}`;
          console.error('[SMSPort]', errMsg);
          await this.safeWriteOutbox(req, 'Failed', idToken);
          return { deliveryStatus: 'Failed', provider: 'ph-sms-gateway', error: errMsg };
        }
        await this.safeWriteOutbox(req, 'Sent', idToken);
        return { deliveryStatus: 'Sent', provider: 'ph-sms-gateway' };
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : 'Unknown SMS error';
        console.error('[SMSPort]', errMsg);
        await this.safeWriteOutbox(req, 'Failed', idToken);
        return { deliveryStatus: 'Failed', provider: 'ph-sms-gateway', error: errMsg };
      }
    }

    await this.safeWriteOutbox(req, 'Logged', idToken);
    return { deliveryStatus: 'Logged', provider: 'mock-outbox' };
  }

  private async safeWriteOutbox(
    req: SmsDispatchRequest,
    deliveryStatus: 'Logged' | 'Sent' | 'Failed',
    idToken?: string
  ): Promise<void> {
    try {
      await this.writeOutbox(
        {
          studentId: req.studentId,
          recipientMobile: req.to,
          type: req.type,
          message: req.message.slice(0, 320),
          deliveryStatus,
        },
        idToken
      );
    } catch (err) {
      console.error('[SMSPort] Failed to log to Test Outbox:', err);
    }
  }
}
