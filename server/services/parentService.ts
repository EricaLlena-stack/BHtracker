import crypto from 'node:crypto';
import type {
  AllowancePeriod,
  DetailLevel,
  Expense,
  ParentConsentPayload,
  ParentGuardian,
  ParentInviteView,
  ParentLink,
  ParentSummaryTransaction,
  PeriodComputation,
  Student,
  WeeklySummary,
} from '../../src/types/domain.ts';
import type { MessengerPort } from '../adapters/messengerPort.ts';
import { getManilaDateString, getManilaWeekStart } from '../domain/allowanceMath.ts';
import { ValidationError } from '../domain/validation.ts';
import { AllowanceRepository, newDocId } from '../repositories/allowanceRepository.ts';

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(24).toString('base64url');
  return { rawToken, tokenHash: hashInviteToken(rawToken) };
}

export class ParentService {
  private repo: AllowanceRepository;
  private messenger: MessengerPort;

  constructor(repo: AllowanceRepository, messenger: MessengerPort) {
    this.repo = repo;
    this.messenger = messenger;
  }

  private buildTransactions(expenses: Expense[], detailLevel: DetailLevel, consentStatus: string): ParentSummaryTransaction[] {
    if (consentStatus !== 'Granted' || detailLevel !== 'FullTransactions') {
      return [];
    }
    return [...expenses]
      .sort((a, b) => (a.expenseDate < b.expenseDate ? 1 : -1))
      .slice(0, 100)
      .map((e) => ({
        amountCentavos: e.amountCentavos,
        category: e.category,
        note: e.note,
        isBiglaangGastos: e.isBiglaangGastos,
        expenseDate: e.expenseDate,
      }));
  }

  /**
   * Syncs any parent response from parentInvites/{tokenHash} back onto parentLinks/{linkId},
   * and keeps parentInvites/{tokenHash} and weeklySummaries up-to-date when consent is Granted.
   */
  async syncConsentAndSummary(params: {
    student: Student;
    activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null;
    expenses: Expense[];
    idToken: string;
    originUrl?: string;
  }): Promise<{
    guardian: ParentGuardian | null;
    link: ParentLink | null;
    weeklySummary: WeeklySummary | null;
  }> {
    const { student, activePeriod, expenses, idToken } = params;
    const guardians = await this.repo.listParentGuardians(student.uid, idToken);
    const links = await this.repo.listParentLinks(student.uid, idToken);
    const guardian = guardians[0] ?? null;
    let link = links.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;

    if (!guardian || !link) {
      return { guardian, link: null, weeklySummary: null };
    }

    // Pull parent's accept/decline decision from parentInvites if still Waiting
    const inviteView = await this.repo.getParentInviteView(link.inviteTokenHash, idToken).catch(() => null);
    if (inviteView && link.parentResponse === 'Waiting' && inviteView.parentResponse !== 'Waiting') {
      const nowIso = inviteView.respondedAt || new Date().toISOString();
      link = await this.repo.updateParentLink(
        link.id,
        inviteView.parentResponse === 'Accepted'
          ? { parentResponse: 'Accepted', acceptedAt: nowIso }
          : { parentResponse: 'Declined', declinedAt: nowIso },
        idToken
      );
    }

    const today = getManilaDateString();
    const weekStart = activePeriod ? getManilaWeekStart(activePeriod.startDate) : getManilaWeekStart(today);
    const periodExpenses = activePeriod ? expenses.filter((e) => e.periodId === activePeriod.id) : [];
    const totalSpentCentavos = activePeriod ? activePeriod.computation.totalSpentCentavos : 0;
    const unexpectedTotalCentavos = activePeriod ? activePeriod.computation.unexpectedTotalCentavos : 0;
    const remainingCentavos = activePeriod ? activePeriod.computation.remainingCentavos : 0;
    const daysLeft = activePeriod ? activePeriod.computation.daysCovered : 0;
    const periodStatus = activePeriod ? activePeriod.status : 'Closed';
    const periodLabel = activePeriod
      ? `${activePeriod.startDate} to ${activePeriod.nextPadalaDate}`
      : 'No active period';

    // Update parentInvites snapshot if not Revoked
    if (link.consentStatus !== 'Revoked' && inviteView) {
      await this.repo
        .updateParentInviteViewByStudent(
          link.inviteTokenHash,
          {
            studentFirstName: student.name.split(' ')[0].slice(0, 60),
            parentName: guardian.name,
            relationship: guardian.relationship,
            consentStatus: link.consentStatus,
            detailLevel: link.detailLevel,
            weekStart,
            periodLabel,
            totalSpentCentavos: link.consentStatus === 'Granted' ? totalSpentCentavos : 0,
            unexpectedTotalCentavos: link.consentStatus === 'Granted' ? unexpectedTotalCentavos : 0,
            remainingCentavos: link.consentStatus === 'Granted' ? remainingCentavos : 0,
            daysLeft: link.consentStatus === 'Granted' ? daysLeft : 0,
            periodStatus,
            transactions: this.buildTransactions(periodExpenses, link.detailLevel, link.consentStatus),
          },
          idToken
        )
        .catch(() => null);
    }

    let weeklySummary: WeeklySummary | null = null;
    const summaries = await this.repo.listWeeklySummaries(student.uid, idToken);
    if (link.consentStatus === 'Granted' && link.parentResponse === 'Accepted' && activePeriod) {
      const existingSummary = summaries.find((s) => s.periodId === activePeriod.id && s.weekStart === weekStart);
      if (existingSummary) {
        weeklySummary = await this.repo.updateWeeklySummary(
          existingSummary.id,
          {
            totalSpentCentavos,
            unexpectedTotalCentavos,
            detailLevel: link.detailLevel,
            deliveryStatus: 'Sent',
          },
          idToken
        );
      } else {
        const sumId = newDocId('sum');
        weeklySummary = await this.repo.createWeeklySummary(
          sumId,
          {
            studentId: student.uid,
            periodId: activePeriod.id,
            weekStart,
            totalSpentCentavos,
            unexpectedTotalCentavos,
            detailLevel: link.detailLevel,
            deliveryStatus: 'Sent',
          },
          idToken
        );
      }
    } else {
      weeklySummary = summaries.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
    }

    return { guardian, link, weeklySummary };
  }

  async getConsentState(params: {
    student: Student;
    activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null;
    expenses: Expense[];
    idToken: string;
    originUrl: string;
  }): Promise<ParentConsentPayload> {
    const { student, activePeriod, expenses, idToken, originUrl } = params;
    const { guardian, link, weeklySummary } = await this.syncConsentAndSummary({
      student,
      activePeriod,
      expenses,
      idToken,
      originUrl,
    });

    if (!guardian || !link) {
      return {
        guardian,
        link: null,
        weeklySummary: null,
        invitePath: null,
        messengerShareText: null,
        preview: null,
      };
    }

    const today = getManilaDateString();
    const weekStart = activePeriod ? getManilaWeekStart(activePeriod.startDate) : getManilaWeekStart(today);
    const periodExpenses = activePeriod ? expenses.filter((e) => e.periodId === activePeriod.id) : [];
    const totalSpentCentavos = activePeriod ? activePeriod.computation.totalSpentCentavos : 0;
    const unexpectedTotalCentavos = activePeriod ? activePeriod.computation.unexpectedTotalCentavos : 0;
    const remainingCentavos = activePeriod ? activePeriod.computation.remainingCentavos : 0;
    const daysLeft = activePeriod ? activePeriod.computation.daysCovered : 0;

    const preview = {
      studentFirstName: student.name.split(' ')[0],
      parentName: guardian.name,
      relationship: guardian.relationship,
      detailLevel: link.detailLevel,
      consentStatus: link.consentStatus,
      weekStart,
      totalSpentCentavos,
      unexpectedTotalCentavos,
      remainingCentavos,
      daysLeft,
      transactions: this.buildTransactions(periodExpenses, link.detailLevel, 'Granted'),
    };

    const share = this.messenger.buildSharePayload({
      studentFirstName: preview.studentFirstName,
      parentName: guardian.name,
      weekStart,
      totalSpentCentavos,
      unexpectedTotalCentavos,
      remainingCentavos,
      daysLeft,
      detailLevel: link.detailLevel,
      readOnlyUrl: `${originUrl}/parent/<your-invite-token>`,
    });

    return {
      guardian,
      link,
      weeklySummary,
      invitePath: null,
      messengerShareText: link.consentStatus === 'Granted' ? share.shareText : null,
      preview,
    };
  }

  async createOrRotateInvite(params: {
    student: Student;
    parentName: string;
    relationship: string;
    detailLevel: DetailLevel;
    grantImmediately: boolean;
    activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null;
    expenses: Expense[];
    idToken: string;
    originUrl: string;
  }): Promise<ParentConsentPayload> {
    const {
      student,
      parentName,
      relationship,
      detailLevel,
      grantImmediately,
      activePeriod,
      expenses,
      idToken,
      originUrl,
    } = params;

    const existingGuardians = await this.repo.listParentGuardians(student.uid, idToken);
    let guardian = existingGuardians[0] ?? null;
    if (guardian) {
      guardian = await this.repo.updateParentGuardian(
        guardian.id,
        { name: parentName, relationship },
        idToken
      );
    } else {
      guardian = await this.repo.createParentGuardian(
        newDocId('par'),
        { studentId: student.uid, name: parentName, relationship },
        idToken
      );
    }

    const existingLinks = await this.repo.listParentLinks(student.uid, idToken);
    const oldLink = existingLinks.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
    if (oldLink) {
      await this.repo.deleteParentInviteView(oldLink.inviteTokenHash, idToken).catch(() => null);
    }

    const { rawToken, tokenHash } = generateInviteToken();
    const consentStatus = grantImmediately ? 'Granted' : 'Pending';
    const nowIso = new Date().toISOString();

    let link: ParentLink;
    if (oldLink) {
      link = await this.repo.updateParentLink(
        oldLink.id,
        {
          consentStatus,
          detailLevel,
          inviteTokenHash: tokenHash,
          parentResponse: 'Waiting',
          ...(grantImmediately ? { consentedAt: nowIso } : {}),
        },
        idToken
      );
    } else {
      link = await this.repo.createParentLink(
        newDocId('lnk'),
        {
          studentId: student.uid,
          parentId: guardian.id,
          consentStatus,
          detailLevel,
          inviteTokenHash: tokenHash,
          parentResponse: 'Waiting',
          ...(grantImmediately ? { consentedAt: nowIso } : {}),
        },
        idToken
      );
    }

    const today = getManilaDateString();
    const weekStart = activePeriod ? getManilaWeekStart(activePeriod.startDate) : getManilaWeekStart(today);
    const periodExpenses = activePeriod ? expenses.filter((e) => e.periodId === activePeriod.id) : [];
    const totalSpentCentavos = activePeriod ? activePeriod.computation.totalSpentCentavos : 0;
    const unexpectedTotalCentavos = activePeriod ? activePeriod.computation.unexpectedTotalCentavos : 0;
    const remainingCentavos = activePeriod ? activePeriod.computation.remainingCentavos : 0;
    const daysLeft = activePeriod ? activePeriod.computation.daysCovered : 0;
    const periodStatus = activePeriod ? activePeriod.status : 'Closed';
    const periodLabel = activePeriod
      ? `${activePeriod.startDate} to ${activePeriod.nextPadalaDate}`
      : 'No active period';

    await this.repo.createParentInviteView(
      tokenHash,
      {
        studentId: student.uid,
        linkId: link.id,
        studentFirstName: student.name.split(' ')[0].slice(0, 60),
        parentName: guardian.name,
        relationship: guardian.relationship,
        consentStatus,
        detailLevel,
        parentResponse: 'Waiting',
        weekStart,
        periodLabel,
        totalSpentCentavos: consentStatus === 'Granted' ? totalSpentCentavos : 0,
        unexpectedTotalCentavos: consentStatus === 'Granted' ? unexpectedTotalCentavos : 0,
        remainingCentavos: consentStatus === 'Granted' ? remainingCentavos : 0,
        daysLeft: consentStatus === 'Granted' ? daysLeft : 0,
        periodStatus,
        transactions: this.buildTransactions(periodExpenses, detailLevel, consentStatus),
      },
      idToken
    );

    const invitePath = `/parent/${rawToken}`;
    const readOnlyUrl = `${originUrl}${invitePath}`;
    const share = this.messenger.buildSharePayload({
      studentFirstName: student.name.split(' ')[0],
      parentName: guardian.name,
      weekStart,
      totalSpentCentavos,
      unexpectedTotalCentavos,
      remainingCentavos,
      daysLeft,
      detailLevel,
      readOnlyUrl,
    });

    return {
      guardian,
      link,
      weeklySummary: null,
      invitePath,
      messengerShareText: share.shareText,
      preview: {
        studentFirstName: student.name.split(' ')[0],
        parentName: guardian.name,
        relationship: guardian.relationship,
        detailLevel,
        consentStatus,
        weekStart,
        totalSpentCentavos,
        unexpectedTotalCentavos,
        remainingCentavos,
        daysLeft,
        transactions: this.buildTransactions(periodExpenses, detailLevel, 'Granted'),
      },
    };
  }

  async updateConsent(params: {
    student: Student;
    detailLevel?: DetailLevel;
    consentStatus?: 'Granted' | 'Pending';
    activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null;
    expenses: Expense[];
    idToken: string;
    originUrl: string;
  }): Promise<ParentConsentPayload> {
    const { student, detailLevel, consentStatus, activePeriod, expenses, idToken, originUrl } = params;
    const links = await this.repo.listParentLinks(student.uid, idToken);
    const link = links.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
    if (!link) {
      throw new ValidationError('Create a parent invite first', 404);
    }
    if (link.consentStatus === 'Revoked') {
      throw new ValidationError('This invite was revoked. Generate a new invite link to re-enable access.', 400);
    }

    const patch: Partial<ParentLink> = {};
    if (detailLevel) patch.detailLevel = detailLevel;
    if (consentStatus) {
      patch.consentStatus = consentStatus;
      if (consentStatus === 'Granted') {
        patch.consentedAt = new Date().toISOString();
      }
    }

    await this.repo.updateParentLink(link.id, patch, idToken);
    return this.getConsentState({ student, activePeriod, expenses, idToken, originUrl });
  }

  async revokeConsent(student: Student, idToken: string): Promise<void> {
    const links = await this.repo.listParentLinks(student.uid, idToken);
    const link = links.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0] ?? null;
    if (!link) return;
    await this.repo.updateParentLink(
      link.id,
      {
        consentStatus: 'Revoked',
        revokedAt: new Date().toISOString(),
      },
      idToken
    );
    await this.repo.deleteParentInviteView(link.inviteTokenHash, idToken).catch(() => null);
  }

  // --- Public Parent Endpoints (no Firebase Auth account) ---
  async getPublicInvite(rawToken: string): Promise<Omit<ParentInviteView, 'studentId' | 'linkId' | 'tokenHash'>> {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      throw new ValidationError('Invalid invite link', 404);
    }
    const tokenHash = hashInviteToken(rawToken);
    let view: ParentInviteView | null = null;
    try {
      view = await this.repo.getParentInviteView(tokenHash);
    } catch {
      throw new ValidationError('This invite link has expired or been revoked by the student.', 403);
    }
    if (!view || view.consentStatus === 'Revoked') {
      throw new ValidationError('This invite link has expired or been revoked by the student.', 403);
    }

    // Strip internal IDs and hide financial data if consent is not Granted or parent hasn't accepted
    const canShowFinancials = view.consentStatus === 'Granted' && view.parentResponse === 'Accepted';
    return {
      studentFirstName: view.studentFirstName,
      parentName: view.parentName,
      relationship: view.relationship,
      consentStatus: view.consentStatus,
      detailLevel: view.detailLevel,
      parentResponse: view.parentResponse,
      weekStart: view.weekStart,
      periodLabel: view.periodLabel,
      totalSpentCentavos: canShowFinancials ? view.totalSpentCentavos : 0,
      unexpectedTotalCentavos: canShowFinancials ? view.unexpectedTotalCentavos : 0,
      remainingCentavos: canShowFinancials ? view.remainingCentavos : 0,
      daysLeft: canShowFinancials ? view.daysLeft : 0,
      periodStatus: view.periodStatus,
      transactions:
        canShowFinancials && view.detailLevel === 'FullTransactions' ? view.transactions : [],
      respondedAt: view.respondedAt,
      createdAt: view.createdAt,
      updatedAt: view.updatedAt,
    };
  }

  async respondToInvite(
    rawToken: string,
    decision: 'Accepted' | 'Declined'
  ): Promise<Omit<ParentInviteView, 'studentId' | 'linkId' | 'tokenHash'>> {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      throw new ValidationError('Invalid invite link', 404);
    }
    const tokenHash = hashInviteToken(rawToken);
    let view: ParentInviteView | null = null;
    try {
      view = await this.repo.getParentInviteView(tokenHash);
    } catch {
      throw new ValidationError('This invite link has been revoked by the student.', 403);
    }
    if (!view || view.consentStatus === 'Revoked') {
      throw new ValidationError('This invite link has been revoked by the student.', 403);
    }
    if (view.parentResponse !== 'Waiting') {
      return this.getPublicInvite(rawToken);
    }

    await this.repo.respondToParentInvite(tokenHash, decision, new Date().toISOString());
    return this.getPublicInvite(rawToken);
  }
}
