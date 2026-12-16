import type { DetailLevel } from '../../src/types/domain.ts';
import { formatCentavosPhp } from '../domain/allowanceMath.ts';

export interface MessengerShareInput {
  studentFirstName: string;
  parentName: string;
  weekStart: string;
  totalSpentCentavos: number;
  unexpectedTotalCentavos: number;
  remainingCentavos: number;
  daysLeft: number;
  detailLevel: DetailLevel;
  readOnlyUrl: string;
}

export interface MessengerShareOutput {
  shareText: string;
  readOnlyUrl: string;
}

export interface MessengerPort {
  buildSharePayload(input: MessengerShareInput): MessengerShareOutput;
}

/**
 * MessengerPort MVP adapter:
 * Does NOT call the Messenger API. Generates human-friendly summary text plus a private
 * read-only web link for the student to Copy or Share via Messenger.
 */
export class ShareLinkMessengerAdapter implements MessengerPort {
  buildSharePayload(input: MessengerShareInput): MessengerShareOutput {
    const spent = formatCentavosPhp(input.totalSpentCentavos);
    const unexpected = formatCentavosPhp(input.unexpectedTotalCentavos);
    const remaining = formatCentavosPhp(input.remainingCentavos);
    const detailNote =
      input.detailLevel === 'FullTransactions'
        ? 'Includes itemized expenses.'
        : 'Totals only (private notes hidden).';

    const shareText = [
      `Hi ${input.parentName}! Here is ${input.studentFirstName}'s weekly baon summary (week of ${input.weekStart}):`,
      `- Total spent: ${spent}`,
      `- Biglaang gastos: ${unexpected}`,
      `- Remaining baon: ${remaining} (${input.daysLeft} ${input.daysLeft === 1 ? 'day' : 'days'} left)`,
      detailNote,
      `View summary: ${input.readOnlyUrl}`,
    ].join('\n');

    return {
      shareText,
      readOnlyUrl: input.readOnlyUrl,
    };
  }
}
