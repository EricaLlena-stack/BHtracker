import crypto from 'node:crypto';
import type {
  AllowancePeriod,
  AuthenticatorConfig,
  Expense,
  NudgeSetting,
  ParentGuardian,
  ParentInviteView,
  ParentLink,
  PilotMetricRecord,
  SmsOutboxMessage,
  Student,
  WeeklySummary,
} from '../../src/types/domain.ts';
import { FirestoreRestClient } from './firestoreRestClient.ts';

export function newDocId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
}

export class AllowanceRepository {
  private db: FirestoreRestClient;

  constructor(db = new FirestoreRestClient()) {
    this.db = db;
  }

  // --- Students ---
  getStudent(uid: string, idToken: string): Promise<Student | null> {
    return this.db.getDoc<Student>('students', uid, idToken);
  }

  createStudent(uid: string, data: Omit<Student, 'createdAt' | 'updatedAt'>, idToken: string): Promise<Student> {
    return this.db.createDoc<Student>('students', uid, data, idToken, ['createdAt', 'updatedAt']);
  }

  updateStudent(uid: string, patch: Pick<Student, 'name' | 'mobileNumber' | 'email'>, idToken: string): Promise<Student> {
    return this.db.updateDoc<Student>('students', uid, patch, idToken, true);
  }

  // --- Nudge Settings ---
  getNudgeSetting(uid: string, idToken: string): Promise<NudgeSetting | null> {
    return this.db.getDoc<NudgeSetting>('nudgeSettings', uid, idToken);
  }

  createNudgeSetting(
    uid: string,
    data: Omit<NudgeSetting, 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<NudgeSetting> {
    return this.db.createDoc<NudgeSetting>('nudgeSettings', uid, data, idToken, ['createdAt', 'updatedAt']);
  }

  updateNudgeSetting(
    uid: string,
    patch: Pick<NudgeSetting, 'thresholdDays' | 'smsEnabled' | 'weekendReminderEnabled'>,
    idToken: string
  ): Promise<NudgeSetting> {
    return this.db.updateDoc<NudgeSetting>('nudgeSettings', uid, patch, idToken, true);
  }

  // --- Allowance Periods ---
  listPeriodsByStudent(uid: string, idToken: string): Promise<AllowancePeriod[]> {
    return this.db.queryByField<AllowancePeriod>('allowancePeriods', 'studentId', uid, 100, idToken);
  }

  getPeriod(periodId: string, idToken: string): Promise<AllowancePeriod | null> {
    return this.db.getDoc<AllowancePeriod>('allowancePeriods', periodId, idToken);
  }

  createPeriod(
    periodId: string,
    data: Omit<AllowancePeriod, 'id' | 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<AllowancePeriod> {
    return this.db.createDoc<AllowancePeriod>('allowancePeriods', periodId, data, idToken, [
      'createdAt',
      'updatedAt',
    ]);
  }

  updatePeriod(
    periodId: string,
    patch: Partial<
      Pick<
        AllowancePeriod,
        | 'startingAmountCentavos'
        | 'nextPadalaDate'
        | 'status'
        | 'totalSpentCentavos'
        | 'remainingCentavos'
        | 'daysCovered'
        | 'lowBalanceNudgeSentAt'
        | 'closedAt'
      >
    >,
    idToken: string
  ): Promise<AllowancePeriod> {
    return this.db.updateDoc<AllowancePeriod>('allowancePeriods', periodId, patch, idToken, true);
  }

  // --- Expenses ---
  listExpensesByStudent(uid: string, idToken: string): Promise<Expense[]> {
    return this.db.queryByField<Expense>('expenses', 'studentId', uid, 300, idToken);
  }

  getExpense(expenseId: string, idToken: string): Promise<Expense | null> {
    return this.db.getDoc<Expense>('expenses', expenseId, idToken);
  }

  createExpense(
    expenseId: string,
    data: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<Expense> {
    return this.db.createDoc<Expense>('expenses', expenseId, data, idToken, ['createdAt', 'updatedAt']);
  }

  updateExpense(
    expenseId: string,
    patch: Pick<Expense, 'amountCentavos' | 'category' | 'note' | 'isBiglaangGastos' | 'expenseDate'>,
    idToken: string
  ): Promise<Expense> {
    return this.db.updateDoc<Expense>('expenses', expenseId, patch, idToken, true);
  }

  deleteExpense(expenseId: string, idToken: string): Promise<void> {
    return this.db.deleteDoc('expenses', expenseId, idToken);
  }

  // --- SMS Outbox ---
  listSmsOutbox(uid: string, idToken: string): Promise<SmsOutboxMessage[]> {
    return this.db.queryByField<SmsOutboxMessage>('smsOutbox', 'studentId', uid, 50, idToken);
  }

  createSmsOutbox(
    data: Omit<SmsOutboxMessage, 'id' | 'createdAt'>,
    idToken: string
  ): Promise<SmsOutboxMessage> {
    const id = newDocId('sms');
    return this.db.createDoc<SmsOutboxMessage>('smsOutbox', id, data, idToken, ['createdAt']);
  }

  // --- Parent Guardian & Consent Links ---
  listParentGuardians(uid: string, idToken: string): Promise<ParentGuardian[]> {
    return this.db.queryByField<ParentGuardian>('parentGuardians', 'studentId', uid, 20, idToken);
  }

  createParentGuardian(
    parentId: string,
    data: Omit<ParentGuardian, 'id' | 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<ParentGuardian> {
    return this.db.createDoc<ParentGuardian>('parentGuardians', parentId, data, idToken, [
      'createdAt',
      'updatedAt',
    ]);
  }

  updateParentGuardian(
    parentId: string,
    patch: Pick<ParentGuardian, 'name' | 'relationship'>,
    idToken: string
  ): Promise<ParentGuardian> {
    return this.db.updateDoc<ParentGuardian>('parentGuardians', parentId, patch, idToken, true);
  }

  listParentLinks(uid: string, idToken: string): Promise<ParentLink[]> {
    return this.db.queryByField<ParentLink>('parentLinks', 'studentId', uid, 20, idToken);
  }

  createParentLink(
    linkId: string,
    data: Omit<ParentLink, 'id' | 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<ParentLink> {
    return this.db.createDoc<ParentLink>('parentLinks', linkId, data, idToken, ['createdAt', 'updatedAt']);
  }

  updateParentLink(
    linkId: string,
    patch: Partial<
      Pick<
        ParentLink,
        | 'consentStatus'
        | 'detailLevel'
        | 'inviteTokenHash'
        | 'parentResponse'
        | 'consentedAt'
        | 'revokedAt'
        | 'acceptedAt'
        | 'declinedAt'
      >
    >,
    idToken: string
  ): Promise<ParentLink> {
    return this.db.updateDoc<ParentLink>('parentLinks', linkId, patch, idToken, true);
  }

  // --- Weekly Summaries ---
  listWeeklySummaries(uid: string, idToken: string): Promise<WeeklySummary[]> {
    return this.db.queryByField<WeeklySummary>('weeklySummaries', 'studentId', uid, 50, idToken);
  }

  createWeeklySummary(
    summaryId: string,
    data: Omit<WeeklySummary, 'id' | 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<WeeklySummary> {
    return this.db.createDoc<WeeklySummary>('weeklySummaries', summaryId, data, idToken, [
      'createdAt',
      'updatedAt',
    ]);
  }

  updateWeeklySummary(
    summaryId: string,
    patch: Pick<WeeklySummary, 'totalSpentCentavos' | 'unexpectedTotalCentavos' | 'detailLevel' | 'deliveryStatus'>,
    idToken: string
  ): Promise<WeeklySummary> {
    return this.db.updateDoc<WeeklySummary>('weeklySummaries', summaryId, patch, idToken, true);
  }

  // --- Public Token-Hash Parent Invite Projection ---
  getParentInviteView(tokenHash: string, idToken?: string): Promise<ParentInviteView | null> {
    return this.db.getDoc<ParentInviteView>('parentInvites', tokenHash, idToken);
  }

  createParentInviteView(
    tokenHash: string,
    data: Omit<ParentInviteView, 'tokenHash' | 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<ParentInviteView> {
    return this.db.createDoc<ParentInviteView>('parentInvites', tokenHash, data, idToken, [
      'createdAt',
      'updatedAt',
    ]);
  }

  updateParentInviteViewByStudent(
    tokenHash: string,
    patch: Partial<
      Pick<
        ParentInviteView,
        | 'studentFirstName'
        | 'parentName'
        | 'relationship'
        | 'consentStatus'
        | 'detailLevel'
        | 'parentResponse'
        | 'weekStart'
        | 'periodLabel'
        | 'totalSpentCentavos'
        | 'unexpectedTotalCentavos'
        | 'remainingCentavos'
        | 'daysLeft'
        | 'periodStatus'
        | 'transactions'
        | 'respondedAt'
      >
    >,
    idToken: string
  ): Promise<ParentInviteView> {
    return this.db.updateDoc<ParentInviteView>('parentInvites', tokenHash, patch, idToken, true);
  }

  respondToParentInvite(
    tokenHash: string,
    parentResponse: 'Accepted' | 'Declined',
    respondedAt: string
  ): Promise<ParentInviteView> {
    // Public update allowed by firestore.rules ONLY on ['parentResponse', 'respondedAt'] without modifying updatedAt
    return this.db.updateDoc<ParentInviteView>(
      'parentInvites',
      tokenHash,
      { parentResponse, respondedAt },
      undefined,
      false
    );
  }

  deleteParentInviteView(tokenHash: string, idToken: string): Promise<void> {
    return this.db.deleteDoc('parentInvites', tokenHash, idToken);
  }

  // --- Anonymous Pilot Metrics ---
  getPilotMetric(uid: string, idToken: string): Promise<PilotMetricRecord | null> {
    return this.db.getDoc<PilotMetricRecord>('pilotMetrics', uid, idToken);
  }

  createPilotMetric(
    uid: string,
    data: Omit<PilotMetricRecord, 'updatedAt'>,
    idToken: string
  ): Promise<PilotMetricRecord> {
    return this.db.createDoc<PilotMetricRecord>('pilotMetrics', uid, data, idToken, ['updatedAt']);
  }

  updatePilotMetric(
    uid: string,
    patch: Omit<PilotMetricRecord, 'studentId' | 'updatedAt'>,
    idToken: string
  ): Promise<PilotMetricRecord> {
    return this.db.updateDoc<PilotMetricRecord>('pilotMetrics', uid, patch, idToken, true);
  }

  listAllPilotMetrics(adminIdToken: string): Promise<PilotMetricRecord[]> {
    return this.db.listCollection<PilotMetricRecord>('pilotMetrics', 500, adminIdToken);
  }

  // --- Authenticator 2FA ---
  getAuthenticator(uid: string, idToken: string): Promise<AuthenticatorConfig | null> {
    return this.db.getDoc<AuthenticatorConfig>('authenticators', uid, idToken);
  }

  createAuthenticator(
    uid: string,
    data: Omit<AuthenticatorConfig, 'createdAt' | 'updatedAt'>,
    idToken: string
  ): Promise<AuthenticatorConfig> {
    return this.db.createDoc<AuthenticatorConfig>('authenticators', uid, data, idToken, [
      'createdAt',
      'updatedAt',
    ]);
  }

  updateAuthenticator(
    uid: string,
    patch: Partial<Pick<AuthenticatorConfig, 'secretBase32' | 'enabled' | 'verifiedAt'>>,
    idToken: string
  ): Promise<AuthenticatorConfig> {
    return this.db.updateDoc<AuthenticatorConfig>('authenticators', uid, patch, idToken, true);
  }

  deleteAuthenticator(uid: string, idToken: string): Promise<void> {
    return this.db.deleteDoc('authenticators', uid, idToken);
  }
}
