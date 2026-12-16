import type {
  Expense,
  NudgeSetting,
  ParentLink,
  PilotMetricRecord,
  PilotMetricsSummary,
} from '../../src/types/domain.ts';
import { getManilaDateString, getManilaWeekStart, isWeekendManila, parseDateStringToUtcMs } from '../domain/allowanceMath.ts';
import { AllowanceRepository } from '../repositories/allowanceRepository.ts';

function has5SameDayIn7Days(sortedUniqueDates: string[]): boolean {
  if (sortedUniqueDates.length < 5) return false;
  const msList = sortedUniqueDates.map((d) => parseDateStringToUtcMs(d));
  for (let i = 0; i < msList.length; i++) {
    let count = 1;
    for (let j = i + 1; j < msList.length; j++) {
      if (msList[j] - msList[i] <= 6 * 86_400_000) {
        count++;
      } else {
        break;
      }
    }
    if (count >= 5) return true;
  }
  return false;
}

export class PilotMetricsService {
  private repo: AllowanceRepository;

  constructor(repo: AllowanceRepository) {
    this.repo = repo;
  }

  /**
   * Computes and stores anonymous per-student aggregate counters into pilotMetrics/{uid}.
   * Zero PII is stored in pilotMetrics.
   */
  async syncForStudent(params: {
    uid: string;
    expenses: Expense[];
    nudgeSetting: NudgeSetting | null;
    parentLink: ParentLink | null;
    summariesCount: number;
    hasCustomNudge?: boolean;
    idToken: string;
  }): Promise<void> {
    const { uid, expenses, nudgeSetting, parentLink, summariesCount, hasCustomNudge, idToken } = params;

    const sameDayDateSet = new Set<string>();
    const activeWeekSet = new Set<string>();
    let weekdayLogsCount = 0;
    let weekendLogsCount = 0;

    for (const exp of expenses) {
      const createdDateManila = exp.createdAt
        ? getManilaDateString(new Date(exp.createdAt))
        : exp.expenseDate;
      if (exp.expenseDate === createdDateManila) {
        sameDayDateSet.add(exp.expenseDate);
      }
      if (isWeekendManila(exp.expenseDate)) {
        weekendLogsCount++;
      } else {
        weekdayLogsCount++;
      }
      activeWeekSet.add(getManilaWeekStart(exp.expenseDate));
    }

    const loggedDates = Array.from(sameDayDateSet).sort().slice(-60);
    const activeWeekKeys = Array.from(activeWeekSet).sort().slice(-20);

    const existing = await this.repo.getPilotMetric(uid, idToken);
    const hasNudgeSet =
      hasCustomNudge ??
      Boolean(
        existing?.hasNudgeSet ||
          (nudgeSetting && (nudgeSetting.thresholdDays !== 2 || !nudgeSetting.smsEnabled || !nudgeSetting.weekendReminderEnabled))
      );

    const consentStatus = parentLink ? parentLink.consentStatus : 'None';
    const detailLevel = parentLink ? parentLink.detailLevel : 'TotalsOnly';
    const parentAccepted = parentLink?.parentResponse === 'Accepted';
    const twoWeekSummaryReceived =
      parentAccepted && consentStatus === 'Granted' && (activeWeekKeys.length >= 2 || summariesCount >= 2);

    const payload: Omit<PilotMetricRecord, 'updatedAt'> = {
      studentId: uid,
      loggedDates,
      weekdayLogsCount,
      weekendLogsCount,
      activeWeekKeys,
      hasNudgeSet,
      consentStatus,
      detailLevel,
      parentAccepted,
      twoWeekSummaryReceived,
    };

    try {
      if (existing) {
        const { studentId: _omit, ...patch } = payload;
        await this.repo.updatePilotMetric(uid, patch, idToken);
      } else {
        await this.repo.createPilotMetric(uid, payload, idToken);
      }
    } catch (err) {
      console.error('[PilotMetricsService] Failed syncing anonymous pilot metric:', err);
    }
  }

  async getSummary(adminIdToken: string): Promise<PilotMetricsSummary> {
    const records = await this.repo.listAllPilotMetrics(adminIdToken);

    let sameDay5PlusOf7Days = 0;
    let weekdayLogsTotal = 0;
    let weekendLogsTotal = 0;
    let week2Returns = 0;
    let studentsWithNudgeSet = 0;
    let totalsOnly = 0;
    let fullTransactions = 0;
    let pending = 0;
    let revoked = 0;
    let parentsAccepted = 0;
    let parentsReceivingTwoWeeks = 0;

    for (const r of records) {
      if (has5SameDayIn7Days(r.loggedDates || [])) sameDay5PlusOf7Days++;
      weekdayLogsTotal += r.weekdayLogsCount || 0;
      weekendLogsTotal += r.weekendLogsCount || 0;
      if ((r.activeWeekKeys || []).length >= 2) week2Returns++;
      if (r.hasNudgeSet) studentsWithNudgeSet++;

      if (r.consentStatus === 'Granted') {
        if (r.detailLevel === 'FullTransactions') fullTransactions++;
        else totalsOnly++;
      } else if (r.consentStatus === 'Pending') {
        pending++;
      } else if (r.consentStatus === 'Revoked') {
        revoked++;
      }

      if (r.parentAccepted) parentsAccepted++;
      if (r.twoWeekSummaryReceived) parentsReceivingTwoWeeks++;
    }

    return {
      totalStudents: records.length,
      sameDay5PlusOf7Days,
      weekdayLogsTotal,
      weekendLogsTotal,
      week2Returns,
      studentsWithNudgeSet,
      consentsByDetailLevel: {
        totalsOnly,
        fullTransactions,
        pending,
        revoked,
      },
      parentsAccepted,
      parentsReceivingTwoWeeks,
      targets: {
        studentsEngagedTarget: 7,
        studentsCohortSize: 10,
        parentsWantSummaryTarget: 5,
        parentsCohortSize: 8,
        parentsTwoWeeksTarget: 3,
      },
    };
  }
}
