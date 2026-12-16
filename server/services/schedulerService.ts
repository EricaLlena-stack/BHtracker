import { getManilaDateString, isWeekendManila } from '../domain/allowanceMath.ts';
import type { SMSPort } from '../adapters/smsPort.ts';
import { schedulerIndex } from './schedulerIndex.ts';

export class SchedulerService {
  private smsPort: SMSPort;

  constructor(smsPort: SMSPort) {
    this.smsPort = smsPort;
  }

  /**
   * Callable by Cloud Scheduler (e.g., daily at 00:05 Asia/Manila).
   * Closes overdue tracked periods in the scheduler index (and overdue periods are also closed
   * automatically whenever any student loads data).
   */
  async closeOverduePeriods(): Promise<{ checked: number; overdueCount: number; todayManila: string }> {
    const todayManila = getManilaDateString();
    const targets = schedulerIndex.listAll();
    let overdueCount = 0;

    for (const t of targets) {
      if (t.nextPadalaDate && todayManila >= t.nextPadalaDate) {
        overdueCount++;
        schedulerIndex.upsert({
          studentId: t.studentId,
          activePeriodId: undefined,
          nextPadalaDate: undefined,
        });
      }
    }

    return { checked: targets.length, overdueCount, todayManila };
  }

  /**
   * Callable by Cloud Scheduler on Saturday and Sunday (Asia/Manila).
   * Dispatches weekend reminder SMS via SMSPort for students who enabled weekend reminders.
   */
  async runWeekendReminders(forceWeekend = false): Promise<{
    ran: boolean;
    todayManila: string;
    sentCount: number;
    skippedReason?: string;
  }> {
    const todayManila = getManilaDateString();
    if (!forceWeekend && !isWeekendManila(todayManila)) {
      return {
        ran: false,
        todayManila,
        sentCount: 0,
        skippedReason: 'Today in Asia/Manila is not Saturday or Sunday',
      };
    }

    const targets = schedulerIndex.listAll();
    let sentCount = 0;

    for (const t of targets) {
      if (!t.weekendReminderEnabled || !t.mobileNumber) continue;
      if (t.lastWeekendReminderDate === todayManila) continue;

      const res = await this.smsPort.sendSMS({
        studentId: t.studentId,
        to: t.mobileNumber,
        type: 'WeekendReminder',
        message: 'Allowance Tracker: Weekend reminder! Log your baon expenses today so your days-left stays accurate.',
      });

      if (res.deliveryStatus !== 'Failed') {
        sentCount++;
        schedulerIndex.upsert({
          studentId: t.studentId,
          lastWeekendReminderDate: todayManila,
        });
      }
    }

    return { ran: true, todayManila, sentCount };
  }
}
