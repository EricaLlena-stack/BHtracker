import type { NudgeSetting, PeriodComputation, SmsOutboxMessage, Student } from '../../src/types/domain.ts';
import type { SMSPort } from '../adapters/smsPort.ts';
import { formatCentavosPhp, getManilaDateString, isWeekendManila } from '../domain/allowanceMath.ts';
import { AllowanceRepository } from '../repositories/allowanceRepository.ts';
import { schedulerIndex } from './schedulerIndex.ts';

export class NudgeService {
  private repo: AllowanceRepository;
  private smsPort: SMSPort;

  constructor(repo: AllowanceRepository, smsPort: SMSPort) {
    this.repo = repo;
    this.smsPort = smsPort;
  }

  async getOrCreateSetting(uid: string, idToken: string): Promise<NudgeSetting> {
    const existing = await this.repo.getNudgeSetting(uid, idToken);
    if (existing) return existing;
    return this.repo.createNudgeSetting(
      uid,
      {
        studentId: uid,
        thresholdDays: 2,
        smsEnabled: true,
        weekendReminderEnabled: true,
      },
      idToken
    );
  }

  async updateSetting(
    uid: string,
    patch: { thresholdDays: number; smsEnabled: boolean; weekendReminderEnabled: boolean },
    idToken: string,
    studentMobile?: string
  ): Promise<NudgeSetting> {
    await this.getOrCreateSetting(uid, idToken);
    const updated = await this.repo.updateNudgeSetting(uid, patch, idToken);
    schedulerIndex.upsert({
      studentId: uid,
      ...(studentMobile ? { mobileNumber: studentMobile } : {}),
      weekendReminderEnabled: updated.weekendReminderEnabled && updated.smsEnabled,
    });
    return updated;
  }

  async listOutbox(uid: string, idToken: string): Promise<SmsOutboxMessage[]> {
    const items = await this.repo.listSmsOutbox(uid, idToken);
    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  /**
   * Sends at most one low-balance/depleted SMS nudge per allowance period when status transitions
   * to LowBalance or Depleted and SMS is enabled. Never throws so expense creation is never blocked.
   */
  async maybeSendLowBalanceNudge(params: {
    student: Student;
    periodId: string;
    alreadySentAt?: string;
    computation: PeriodComputation;
    setting: NudgeSetting;
    idToken: string;
  }): Promise<string | undefined> {
    const { student, periodId, alreadySentAt, computation, setting, idToken } = params;
    if (!setting.smsEnabled) return alreadySentAt;
    if (alreadySentAt) return alreadySentAt;
    if (computation.status !== 'LowBalance' && computation.status !== 'Depleted') {
      return alreadySentAt;
    }

    const message =
      computation.status === 'Depleted'
        ? `Allowance Tracker: Hi ${student.name.split(' ')[0]}, ubos na ang baon mo (${formatCentavosPhp(0)} left). ${computation.daysUntilPadala} days pa before next padala.`
        : `Allowance Tracker: Hi ${student.name.split(' ')[0]}, ${computation.daysCovered} ${computation.daysCovered === 1 ? 'day' : 'days'} na lang ang baon mo (${formatCentavosPhp(computation.remainingCentavos)} left) vs ${computation.daysUntilPadala} days to next padala.`;

    try {
      const result = await this.smsPort.sendSMS(
        {
          studentId: student.uid,
          to: student.mobileNumber,
          type: 'LowBalance',
          message,
        },
        idToken
      );
      if (result.deliveryStatus === 'Failed') {
        console.error('[NudgeService] LowBalance SMS failed:', result.error);
        return undefined;
      }
      const sentAt = new Date().toISOString();
      await this.repo.updatePeriod(periodId, { lowBalanceNudgeSentAt: sentAt }, idToken);
      return sentAt;
    } catch (err) {
      console.error('[NudgeService] Unexpected error sending LowBalance nudge:', err);
      return undefined;
    }
  }

  /**
   * Sends a weekend reminder SMS if today in Manila is Saturday or Sunday (or forced for testing).
   */
  async sendWeekendReminderForStudent(
    student: Student,
    setting: NudgeSetting,
    idToken: string,
    ignoreDayCheck = false
  ): Promise<{ sent: boolean; reason?: string }> {
    const today = getManilaDateString();
    if (!ignoreDayCheck && !isWeekendManila(today)) {
      return { sent: false, reason: 'Weekend reminders only send on Saturday or Sunday (Asia/Manila).' };
    }
    if (!setting.smsEnabled || !setting.weekendReminderEnabled) {
      return { sent: false, reason: 'Weekend reminder or SMS notifications are turned off.' };
    }

    const message = `Allowance Tracker: Weekend check-in, ${student.name.split(' ')[0]}! Huwag kalimutan i-log ang gastos ngayong araw para alam mo kung ilang days pa ang baon mo.`;
    const res = await this.smsPort.sendSMS(
      {
        studentId: student.uid,
        to: student.mobileNumber,
        type: 'WeekendReminder',
        message,
      },
      idToken
    );

    schedulerIndex.upsert({
      studentId: student.uid,
      mobileNumber: student.mobileNumber,
      weekendReminderEnabled: true,
      lastWeekendReminderDate: today,
    });

    return { sent: res.deliveryStatus !== 'Failed', reason: res.error };
  }
}
