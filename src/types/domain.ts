export const EXPENSE_CATEGORIES = [
  'Food',
  'Transport',
  'School Requirement',
  'Social',
  'Emergency',
  'Other',
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export type PeriodStatus = 'Active' | 'LowBalance' | 'Depleted' | 'Closed';

export type ConsentStatus = 'Pending' | 'Granted' | 'Revoked';

export type DetailLevel = 'TotalsOnly' | 'FullTransactions';

export type ParentResponse = 'Waiting' | 'Accepted' | 'Declined';

export type SummaryDeliveryStatus = 'Queued' | 'Sent' | 'Failed';

export type SmsMessageType = 'LowBalance' | 'WeekendReminder';

export interface Student {
  uid: string;
  name: string;
  mobileNumber: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface NudgeSetting {
  studentId: string;
  thresholdDays: number;
  smsEnabled: boolean;
  weekendReminderEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AllowancePeriod {
  id: string;
  studentId: string;
  startingAmountCentavos: number;
  startDate: string;
  nextPadalaDate: string;
  status: PeriodStatus;
  totalSpentCentavos: number;
  remainingCentavos: number;
  daysCovered: number;
  lowBalanceNudgeSentAt?: string;
  closedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Expense {
  id: string;
  studentId: string;
  periodId: string;
  amountCentavos: number;
  category: ExpenseCategory;
  note: string;
  isBiglaangGastos: boolean;
  expenseDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParentGuardian {
  id: string;
  studentId: string;
  name: string;
  relationship: string;
  createdAt: string;
  updatedAt: string;
}

export interface ParentLink {
  id: string;
  studentId: string;
  parentId: string;
  consentStatus: ConsentStatus;
  detailLevel: DetailLevel;
  inviteTokenHash: string;
  parentResponse: ParentResponse;
  consentedAt?: string;
  revokedAt?: string;
  acceptedAt?: string;
  declinedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklySummary {
  id: string;
  studentId: string;
  periodId: string;
  weekStart: string;
  totalSpentCentavos: number;
  unexpectedTotalCentavos: number;
  detailLevel: DetailLevel;
  deliveryStatus: SummaryDeliveryStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SmsOutboxMessage {
  id: string;
  studentId: string;
  recipientMobile: string;
  type: SmsMessageType;
  message: string;
  deliveryStatus: 'Logged' | 'Sent' | 'Failed';
  createdAt: string;
}

export interface ParentSummaryTransaction {
  amountCentavos: number;
  category: ExpenseCategory;
  note: string;
  isBiglaangGastos: boolean;
  expenseDate: string;
}

export interface ParentInviteView {
  tokenHash: string;
  studentId: string;
  linkId: string;
  studentFirstName: string;
  parentName: string;
  relationship: string;
  consentStatus: ConsentStatus;
  detailLevel: DetailLevel;
  parentResponse: ParentResponse;
  weekStart: string;
  periodLabel: string;
  totalSpentCentavos: number;
  unexpectedTotalCentavos: number;
  remainingCentavos: number;
  daysLeft: number;
  periodStatus: PeriodStatus;
  transactions: ParentSummaryTransaction[];
  respondedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PilotMetricRecord {
  studentId: string;
  loggedDates: string[];
  weekdayLogsCount: number;
  weekendLogsCount: number;
  activeWeekKeys: string[];
  hasNudgeSet: boolean;
  consentStatus: ConsentStatus | 'None';
  detailLevel: DetailLevel;
  parentAccepted: boolean;
  twoWeekSummaryReceived: boolean;
  updatedAt: string;
}

export interface PeriodComputation {
  periodDays: number;
  dailyBudgetCentavos: number;
  totalSpentCentavos: number;
  unexpectedTotalCentavos: number;
  remainingCentavos: number;
  daysCovered: number;
  daysUntilPadala: number;
  status: PeriodStatus;
}

export interface DashboardPayload {
  student: Student | null;
  isAdmin: boolean;
  todayManila: string;
  nudgeSetting: NudgeSetting;
  activePeriod: (AllowancePeriod & { computation: PeriodComputation }) | null;
  recentExpenses: Expense[];
  pastPeriods: AllowancePeriod[];
}

export interface ParentConsentPayload {
  guardian: ParentGuardian | null;
  link: ParentLink | null;
  weeklySummary: WeeklySummary | null;
  invitePath: string | null;
  messengerShareText: string | null;
  preview: {
    studentFirstName: string;
    parentName: string;
    relationship: string;
    detailLevel: DetailLevel;
    consentStatus: ConsentStatus;
    weekStart: string;
    totalSpentCentavos: number;
    unexpectedTotalCentavos: number;
    remainingCentavos: number;
    daysLeft: number;
    transactions: ParentSummaryTransaction[];
  } | null;
}

export interface PilotMetricsSummary {
  totalStudents: number;
  sameDay5PlusOf7Days: number;
  weekdayLogsTotal: number;
  weekendLogsTotal: number;
  week2Returns: number;
  studentsWithNudgeSet: number;
  consentsByDetailLevel: {
    totalsOnly: number;
    fullTransactions: number;
    pending: number;
    revoked: number;
  };
  parentsAccepted: number;
  parentsReceivingTwoWeeks: number;
  targets: {
    studentsEngagedTarget: number;
    studentsCohortSize: number;
    parentsWantSummaryTarget: number;
    parentsCohortSize: number;
    parentsTwoWeeksTarget: number;
  };
}

export interface AuthenticatorConfig {
  studentId: string;
  secretBase32: string;
  enabled: boolean;
  verifiedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TotpStatusPayload {
  enabled: boolean;
  verified: boolean;
}

export interface TotpSetupPayload {
  secretBase32: string;
  otpauthUri: string;
  qrDataUrl: string;
}

