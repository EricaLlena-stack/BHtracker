import type {
  AllowancePeriod,
  DashboardPayload,
  Expense,
  ExpenseCategory,
  PeriodComputation,
  Student,
} from '../../src/types/domain.ts';
import {
  addCalendarDays,
  computeAllowancePeriod,
  getManilaDateString,
} from '../domain/allowanceMath.ts';
import { ValidationError } from '../domain/validation.ts';
import { AllowanceRepository, newDocId } from '../repositories/allowanceRepository.ts';
import { NudgeService } from './nudgeService.ts';
import { ParentService } from './parentService.ts';
import { PilotMetricsService } from './pilotMetricsService.ts';
import { schedulerIndex } from './schedulerIndex.ts';

export class AllowanceService {
  private repo: AllowanceRepository;
  private nudgeService: NudgeService;
  private parentService: ParentService;
  private pilotMetricsService: PilotMetricsService;

  constructor(
    repo: AllowanceRepository,
    nudgeService: NudgeService,
    parentService: ParentService,
    pilotMetricsService: PilotMetricsService
  ) {
    this.repo = repo;
    this.nudgeService = nudgeService;
    this.parentService = parentService;
    this.pilotMetricsService = pilotMetricsService;
  }

  /**
   * Auto-closes any period where today (Asia/Manila) >= nextPadalaDate,
   * and recalculates active periods against current expenses and threshold.
   */
  private async reconcilePeriods(
    uid: string,
    thresholdDays: number,
    idToken: string
  ): Promise<{
    activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null;
    pastPeriods: AllowancePeriod[];
    expenses: Expense[];
  }> {
    const todayManila = getManilaDateString();
    const [periods, expenses] = await Promise.all([
      this.repo.listPeriodsByStudent(uid, idToken),
      this.repo.listExpensesByStudent(uid, idToken),
    ]);

    const sortedPeriods = [...periods].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    let activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null = null;
    const pastPeriods: AllowancePeriod[] = [];

    for (const p of sortedPeriods) {
      const periodExpenses = expenses.filter((e) => e.periodId === p.id);
      const comp = computeAllowancePeriod({
        startingAmountCentavos: p.startingAmountCentavos,
        startDate: p.startDate,
        nextPadalaDate: p.nextPadalaDate,
        expenses: periodExpenses,
        thresholdDays,
        todayManila,
        alreadyClosed: p.status === 'Closed',
      });

      if (p.status !== 'Closed' && comp.status === 'Closed') {
        const closed = await this.repo.updatePeriod(
          p.id,
          {
            status: 'Closed',
            totalSpentCentavos: comp.totalSpentCentavos,
            remainingCentavos: comp.remainingCentavos,
            daysCovered: comp.daysCovered,
            closedAt: new Date().toISOString(),
          },
          idToken
        );
        pastPeriods.push(closed);
      } else if (p.status === 'Closed') {
        pastPeriods.push(p);
      } else if (!activePeriod) {
        // Keep open period synced if computation changed (e.g. thresholdDays or day rolled forward)
        let current = p;
        if (
          p.status !== comp.status ||
          p.totalSpentCentavos !== comp.totalSpentCentavos ||
          p.remainingCentavos !== comp.remainingCentavos ||
          p.daysCovered !== comp.daysCovered
        ) {
          current = await this.repo.updatePeriod(
            p.id,
            {
              status: comp.status,
              totalSpentCentavos: comp.totalSpentCentavos,
              remainingCentavos: comp.remainingCentavos,
              daysCovered: comp.daysCovered,
            },
            idToken
          );
        }
        activePeriod = { ...current, computation: comp };
      } else {
        // Any older unclosed period gets closed automatically when a newer one exists
        const closed = await this.repo.updatePeriod(
          p.id,
          {
            status: 'Closed',
            totalSpentCentavos: comp.totalSpentCentavos,
            remainingCentavos: comp.remainingCentavos,
            daysCovered: comp.daysCovered,
            closedAt: new Date().toISOString(),
          },
          idToken
        );
        pastPeriods.push(closed);
      }
    }

    return { activePeriod, pastPeriods, expenses };
  }

  async saveProfile(
    uid: string,
    email: string,
    name: string,
    mobileNumber: string,
    idToken: string
  ): Promise<Student> {
    const existing = await this.repo.getStudent(uid, idToken);
    let student: Student;
    if (existing) {
      student = await this.repo.updateStudent(uid, { name, mobileNumber, email }, idToken);
    } else {
      student = await this.repo.createStudent(uid, { uid, name, mobileNumber, email }, idToken);
    }

    const nudge = await this.nudgeService.getOrCreateSetting(uid, idToken);
    schedulerIndex.upsert({
      studentId: uid,
      mobileNumber: student.mobileNumber,
      weekendReminderEnabled: nudge.weekendReminderEnabled && nudge.smsEnabled,
    });
    return student;
  }

  async getDashboard(uid: string, email: string, idToken: string): Promise<DashboardPayload> {
    const adminEmail = (process.env.ADMIN_EMAIL || 'edgarllena58@gmail.com').trim().toLowerCase();
    const isAdmin = email.trim().toLowerCase() === adminEmail;

    const student = await this.repo.getStudent(uid, idToken);
    const nudgeSetting = await this.nudgeService.getOrCreateSetting(uid, idToken);
    const todayManila = getManilaDateString();

    if (!student) {
      return {
        student: null,
        isAdmin,
        todayManila,
        nudgeSetting,
        activePeriod: null,
        recentExpenses: [],
        pastPeriods: [],
      };
    }

    const { activePeriod, pastPeriods, expenses } = await this.reconcilePeriods(
      uid,
      nudgeSetting.thresholdDays,
      idToken
    );

    schedulerIndex.upsert({
      studentId: uid,
      mobileNumber: student.mobileNumber,
      weekendReminderEnabled: nudgeSetting.weekendReminderEnabled && nudgeSetting.smsEnabled,
      activePeriodId: activePeriod?.id,
      nextPadalaDate: activePeriod?.nextPadalaDate,
    });

    // Keep parent link, weekly summary, and anonymous pilot metrics in sync
    const { link } = await this.parentService.syncConsentAndSummary({
      student,
      activePeriod,
      expenses,
      idToken,
    });
    const summaries = await this.repo.listWeeklySummaries(uid, idToken);
    await this.pilotMetricsService.syncForStudent({
      uid,
      expenses,
      nudgeSetting,
      parentLink: link,
      summariesCount: summaries.length,
      idToken,
    });

    const recentExpenses = activePeriod
      ? expenses
          .filter((e) => e.periodId === activePeriod.id)
          .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      : [];

    return {
      student,
      isAdmin,
      todayManila,
      nudgeSetting,
      activePeriod,
      recentExpenses,
      pastPeriods,
    };
  }

  async createAllowancePeriod(params: {
    uid: string;
    startingAmountCentavos: number;
    nextPadalaDate: string;
    idToken: string;
  }): Promise<AllowancePeriod> {
    const { uid, startingAmountCentavos, nextPadalaDate, idToken } = params;
    const student = await this.repo.getStudent(uid, idToken);
    if (!student) {
      throw new ValidationError('Complete your student profile first', 400);
    }

    const todayManila = getManilaDateString();
    if (nextPadalaDate <= todayManila) {
      throw new ValidationError('Next padala date must be after today (Asia/Manila)', 400);
    }

    const nudgeSetting = await this.nudgeService.getOrCreateSetting(uid, idToken);
    const { activePeriod } = await this.reconcilePeriods(uid, nudgeSetting.thresholdDays, idToken);

    // Close existing open period cleanly before opening a new one
    if (activePeriod) {
      await this.repo.updatePeriod(
        activePeriod.id,
        { status: 'Closed', closedAt: new Date().toISOString() },
        idToken
      );
    }

    const comp = computeAllowancePeriod({
      startingAmountCentavos,
      startDate: todayManila,
      nextPadalaDate,
      expenses: [],
      thresholdDays: nudgeSetting.thresholdDays,
      todayManila,
    });

    const created = await this.repo.createPeriod(
      newDocId('per'),
      {
        studentId: uid,
        startingAmountCentavos,
        startDate: todayManila,
        nextPadalaDate,
        status: comp.status,
        totalSpentCentavos: 0,
        remainingCentavos: comp.remainingCentavos,
        daysCovered: comp.daysCovered,
      },
      idToken
    );

    schedulerIndex.upsert({
      studentId: uid,
      mobileNumber: student.mobileNumber,
      weekendReminderEnabled: nudgeSetting.weekendReminderEnabled && nudgeSetting.smsEnabled,
      activePeriodId: created.id,
      nextPadalaDate: created.nextPadalaDate,
    });

    return created;
  }

  async addExpense(params: {
    uid: string;
    amountCentavos: number;
    category: ExpenseCategory;
    note: string;
    isBiglaangGastos: boolean;
    expenseDate?: string;
    idToken: string;
  }): Promise<{ expense: Expense; period: AllowancePeriod & { computation: PeriodComputation } }> {
    const { uid, amountCentavos, category, note, isBiglaangGastos, idToken } = params;
    const student = await this.repo.getStudent(uid, idToken);
    if (!student) {
      throw new ValidationError('Complete your student profile first', 400);
    }

    const nudgeSetting = await this.nudgeService.getOrCreateSetting(uid, idToken);
    const { activePeriod, expenses } = await this.reconcilePeriods(
      uid,
      nudgeSetting.thresholdDays,
      idToken
    );
    if (!activePeriod) {
      throw new ValidationError('Set your weekly baon and next padala date first', 400);
    }

    const todayManila = getManilaDateString();
    const expenseDate = params.expenseDate || todayManila;

    const expense = await this.repo.createExpense(
      newDocId('exp'),
      {
        studentId: uid,
        periodId: activePeriod.id,
        amountCentavos,
        category,
        note,
        isBiglaangGastos,
        expenseDate,
      },
      idToken
    );

    const periodExpenses = [...expenses.filter((e) => e.periodId === activePeriod.id), expense];
    const comp = computeAllowancePeriod({
      startingAmountCentavos: activePeriod.startingAmountCentavos,
      startDate: activePeriod.startDate,
      nextPadalaDate: activePeriod.nextPadalaDate,
      expenses: periodExpenses,
      thresholdDays: nudgeSetting.thresholdDays,
      todayManila,
    });

    const updatedPeriod = await this.repo.updatePeriod(
      activePeriod.id,
      {
        status: comp.status,
        totalSpentCentavos: comp.totalSpentCentavos,
        remainingCentavos: comp.remainingCentavos,
        daysCovered: comp.daysCovered,
      },
      idToken
    );

    // Non-blocking SMS nudge on LowBalance or Depleted
    const sentAt = await this.nudgeService.maybeSendLowBalanceNudge({
      student,
      periodId: activePeriod.id,
      alreadySentAt: activePeriod.lowBalanceNudgeSentAt,
      computation: comp,
      setting: nudgeSetting,
      idToken,
    });
    if (sentAt) {
      updatedPeriod.lowBalanceNudgeSentAt = sentAt;
    }

    const enrichedPeriod = { ...updatedPeriod, computation: comp };
    const allExpenses = [...expenses, expense];
    const { link } = await this.parentService.syncConsentAndSummary({
      student,
      activePeriod: enrichedPeriod,
      expenses: allExpenses,
      idToken,
    });
    const summaries = await this.repo.listWeeklySummaries(uid, idToken);
    await this.pilotMetricsService.syncForStudent({
      uid,
      expenses: allExpenses,
      nudgeSetting,
      parentLink: link,
      summariesCount: summaries.length,
      idToken,
    });

    return { expense, period: enrichedPeriod };
  }

  async updateExpense(params: {
    uid: string;
    expenseId: string;
    amountCentavos: number;
    category: ExpenseCategory;
    note: string;
    isBiglaangGastos: boolean;
    expenseDate: string;
    idToken: string;
  }): Promise<{ expense: Expense; period: AllowancePeriod & { computation: PeriodComputation } }> {
    const { uid, expenseId, amountCentavos, category, note, isBiglaangGastos, expenseDate, idToken } = params;
    const student = await this.repo.getStudent(uid, idToken);
    if (!student) throw new ValidationError('Student profile not found', 404);

    const existing = await this.repo.getExpense(expenseId, idToken);
    if (!existing || existing.studentId !== uid) {
      throw new ValidationError('Expense not found', 404);
    }

    const nudgeSetting = await this.nudgeService.getOrCreateSetting(uid, idToken);
    const { activePeriod, expenses } = await this.reconcilePeriods(uid, nudgeSetting.thresholdDays, idToken);
    if (!activePeriod || existing.periodId !== activePeriod.id) {
      throw new ValidationError('Closed periods cannot be edited', 400);
    }

    const updatedExpense = await this.repo.updateExpense(
      expenseId,
      { amountCentavos, category, note, isBiglaangGastos, expenseDate },
      idToken
    );

    const allExpenses = expenses.map((e) => (e.id === expenseId ? updatedExpense : e));
    const periodExpenses = allExpenses.filter((e) => e.periodId === activePeriod.id);
    const todayManila = getManilaDateString();
    const comp = computeAllowancePeriod({
      startingAmountCentavos: activePeriod.startingAmountCentavos,
      startDate: activePeriod.startDate,
      nextPadalaDate: activePeriod.nextPadalaDate,
      expenses: periodExpenses,
      thresholdDays: nudgeSetting.thresholdDays,
      todayManila,
    });

    const updatedPeriod = await this.repo.updatePeriod(
      activePeriod.id,
      {
        status: comp.status,
        totalSpentCentavos: comp.totalSpentCentavos,
        remainingCentavos: comp.remainingCentavos,
        daysCovered: comp.daysCovered,
      },
      idToken
    );

    await this.nudgeService.maybeSendLowBalanceNudge({
      student,
      periodId: activePeriod.id,
      alreadySentAt: activePeriod.lowBalanceNudgeSentAt,
      computation: comp,
      setting: nudgeSetting,
      idToken,
    });

    const enrichedPeriod = { ...updatedPeriod, computation: comp };
    const { link } = await this.parentService.syncConsentAndSummary({
      student,
      activePeriod: enrichedPeriod,
      expenses: allExpenses,
      idToken,
    });
    const summaries = await this.repo.listWeeklySummaries(uid, idToken);
    await this.pilotMetricsService.syncForStudent({
      uid,
      expenses: allExpenses,
      nudgeSetting,
      parentLink: link,
      summariesCount: summaries.length,
      idToken,
    });

    return { expense: updatedExpense, period: enrichedPeriod };
  }

  async deleteExpense(uid: string, expenseId: string, idToken: string): Promise<void> {
    const student = await this.repo.getStudent(uid, idToken);
    if (!student) throw new ValidationError('Student profile not found', 404);

    const existing = await this.repo.getExpense(expenseId, idToken);
    if (!existing || existing.studentId !== uid) {
      throw new ValidationError('Expense not found', 404);
    }

    const nudgeSetting = await this.nudgeService.getOrCreateSetting(uid, idToken);
    const { activePeriod, expenses } = await this.reconcilePeriods(uid, nudgeSetting.thresholdDays, idToken);
    if (!activePeriod || existing.periodId !== activePeriod.id) {
      throw new ValidationError('Expenses in a closed period cannot be deleted', 400);
    }

    await this.repo.deleteExpense(expenseId, idToken);

    const allExpenses = expenses.filter((e) => e.id !== expenseId);
    const periodExpenses = allExpenses.filter((e) => e.periodId === activePeriod.id);
    const todayManila = getManilaDateString();
    const comp = computeAllowancePeriod({
      startingAmountCentavos: activePeriod.startingAmountCentavos,
      startDate: activePeriod.startDate,
      nextPadalaDate: activePeriod.nextPadalaDate,
      expenses: periodExpenses,
      thresholdDays: nudgeSetting.thresholdDays,
      todayManila,
    });

    const updatedPeriod = await this.repo.updatePeriod(
      activePeriod.id,
      {
        status: comp.status,
        totalSpentCentavos: comp.totalSpentCentavos,
        remainingCentavos: comp.remainingCentavos,
        daysCovered: comp.daysCovered,
      },
      idToken
    );

    const enrichedPeriod = { ...updatedPeriod, computation: comp };
    const { link } = await this.parentService.syncConsentAndSummary({
      student,
      activePeriod: enrichedPeriod,
      expenses: allExpenses,
      idToken,
    });
    const summaries = await this.repo.listWeeklySummaries(uid, idToken);
    await this.pilotMetricsService.syncForStudent({
      uid,
      expenses: allExpenses,
      nudgeSetting,
      parentLink: link,
      summariesCount: summaries.length,
      idToken,
    });
  }

  /**
   * Explicit demo data seeder (only called when user clicks "Load Sample Data").
   */
  async seedSampleData(uid: string, email: string, displayName: string, idToken: string): Promise<void> {
    let student = await this.repo.getStudent(uid, idToken);
    if (!student) {
      student = await this.saveProfile(
        uid,
        email,
        displayName || 'Marco Villanueva (BSIS 4A)',
        '09171234567',
        idToken
      );
    }

    const nudgeSetting = await this.nudgeService.getOrCreateSetting(uid, idToken);
    const existingPeriods = await this.repo.listPeriodsByStudent(uid, idToken);
    if (existingPeriods.length > 0) {
      throw new ValidationError('Sample data is only loaded when you have no allowance periods yet', 400);
    }

    const today = getManilaDateString();
    const pastStart = addCalendarDays(today, -10);
    const pastEnd = addCalendarDays(today, -3);

    // 1. Create a past Closed period
    const pastPeriod = await this.repo.createPeriod(
      newDocId('per'),
      {
        studentId: uid,
        startingAmountCentavos: 140000,
        startDate: pastStart,
        nextPadalaDate: pastEnd,
        status: 'Closed',
        totalSpentCentavos: 128000,
        remainingCentavos: 12000,
        daysCovered: 0,
        closedAt: new Date().toISOString(),
      },
      idToken
    );

    // 2. Create current Active period (₱1,400 over 7 days = ₱200/day)
    const activeStart = addCalendarDays(today, -2);
    const nextPadala = addCalendarDays(today, 5);

    const activePeriod = await this.repo.createPeriod(
      newDocId('per'),
      {
        studentId: uid,
        startingAmountCentavos: 140000,
        startDate: activeStart,
        nextPadalaDate: nextPadala,
        status: 'Active',
        totalSpentCentavos: 0,
        remainingCentavos: 140000,
        daysCovered: 7,
      },
      idToken
    );

    const sampleExpenses: Array<{
      amountCentavos: number;
      category: ExpenseCategory;
      note: string;
      isBiglaangGastos: boolean;
      expenseDate: string;
      periodId: string;
    }> = [
      {
        periodId: pastPeriod.id,
        amountCentavos: 128000,
        category: 'Food',
        note: 'Last week carinderia & boarding house meals',
        isBiglaangGastos: false,
        expenseDate: addCalendarDays(pastStart, 2),
      },
      {
        periodId: activePeriod.id,
        amountCentavos: 8500,
        category: 'Food',
        note: 'Lunch sa carinderia near SSU Bulan gate',
        isBiglaangGastos: false,
        expenseDate: addCalendarDays(today, -2),
      },
      {
        periodId: activePeriod.id,
        amountCentavos: 4000,
        category: 'Transport',
        note: 'Tricycle papuntang campus',
        isBiglaangGastos: false,
        expenseDate: addCalendarDays(today, -1),
      },
      {
        periodId: activePeriod.id,
        amountCentavos: 35000,
        category: 'School Requirement',
        note: 'BSIS capstone binding & rush printing',
        isBiglaangGastos: true,
        expenseDate: today,
      },
      {
        periodId: activePeriod.id,
        amountCentavos: 12500,
        category: 'Food',
        note: 'Dinner & drinking water refill',
        isBiglaangGastos: false,
        expenseDate: today,
      },
    ];

    const createdExpenses: Expense[] = [];
    for (const item of sampleExpenses) {
      const exp = await this.repo.createExpense(
        newDocId('exp'),
        { studentId: uid, ...item },
        idToken
      );
      createdExpenses.push(exp);
    }

    const activeExpenses = createdExpenses.filter((e) => e.periodId === activePeriod.id);
    const comp = computeAllowancePeriod({
      startingAmountCentavos: activePeriod.startingAmountCentavos,
      startDate: activePeriod.startDate,
      nextPadalaDate: activePeriod.nextPadalaDate,
      expenses: activeExpenses,
      thresholdDays: nudgeSetting.thresholdDays,
      todayManila: today,
    });

    await this.repo.updatePeriod(
      activePeriod.id,
      {
        status: comp.status,
        totalSpentCentavos: comp.totalSpentCentavos,
        remainingCentavos: comp.remainingCentavos,
        daysCovered: comp.daysCovered,
      },
      idToken
    );

    await this.pilotMetricsService.syncForStudent({
      uid,
      expenses: createdExpenses,
      nudgeSetting,
      parentLink: null,
      summariesCount: 0,
      idToken,
    });
  }
}
