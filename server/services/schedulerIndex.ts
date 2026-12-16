import fs from 'node:fs';
import path from 'node:path';

export interface SchedulerTarget {
  studentId: string;
  mobileNumber: string;
  weekendReminderEnabled: boolean;
  activePeriodId?: string;
  nextPadalaDate?: string;
  lastWeekendReminderDate?: string;
}

const INDEX_FILE = path.resolve('/tmp', 'allowance-tracker-scheduler-index.json');

/**
 * Lightweight persisted registry for Cloud Scheduler endpoints so weekend reminders
 * and overdue period checks work cleanly across requests without relying on in-memory timers.
 */
export class SchedulerIndex {
  private targets = new Map<string, SchedulerTarget>();

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(INDEX_FILE)) {
        const raw = fs.readFileSync(INDEX_FILE, 'utf8');
        const parsed = JSON.parse(raw) as SchedulerTarget[];
        for (const item of parsed) {
          if (item && item.studentId) {
            this.targets.set(item.studentId, item);
          }
        }
      }
    } catch {
      // Ignore corrupt temp index
    }
  }

  private save(): void {
    try {
      fs.writeFileSync(INDEX_FILE, JSON.stringify(Array.from(this.targets.values())), 'utf8');
    } catch {
      // Ignore write failures in read-only sandboxes
    }
  }

  upsert(partial: Partial<SchedulerTarget> & { studentId: string }): void {
    const existing = this.targets.get(partial.studentId) ?? {
      studentId: partial.studentId,
      mobileNumber: '',
      weekendReminderEnabled: false,
    };
    this.targets.set(partial.studentId, { ...existing, ...partial });
    this.save();
  }

  listAll(): SchedulerTarget[] {
    return Array.from(this.targets.values());
  }
}

export const schedulerIndex = new SchedulerIndex();
