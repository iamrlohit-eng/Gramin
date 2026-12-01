export type LanguageCode = 'en' | 'kn' | 'hi';

export type DistrictOption = 'Davangere' | 'Harihar' | 'Channagiri' | 'Jagalur';

export type BusinessStage = 'new' | 'existing';

export type AreaType = 'rural' | 'urban';

export type CategoryOption = 'Women' | 'SC/ST' | 'OBC' | 'General';

export interface UserAddress {
  country: string;
  state: string;
  district: string;
  village: string;
  pincode: string;
}

export interface DprRequestPayload {
  user_query: string;
  language: LanguageCode;
  business_stage?: BusinessStage;
  country?: string;
  state?: string;
  district: string;
  village?: string;
  pincode?: string;
  area_type?: AreaType;
  total_budget: number;
  own_contribution?: number;
  loan_required?: number;
  category: CategoryOption;
}

export interface LocalApplicantPii {
  applicantName: string;
  applicantPhone: string;
}

export interface MonthlyCashFlowPoint {
  month: string;
  monthIndex: number;
  revenue: number;
  expenses: number;
  netCashFlow: number;
  cumulativeProfit: number;
}

export interface CostBreakdownItem {
  item: string;
  type: 'CapEx' | 'Working Capital';
  amount: number;
}

export type YojanaCode =
  | 'PMEGP'
  | 'UDYOGINI'
  | 'PM_MUDRA'
  | 'PM_VISHWAKARMA'
  | 'PMFME'
  | 'LAKHPATI_DIDI';

export interface GovtYojanaInfo {
  code: YojanaCode;
  badge: string;
  scope: 'Central' | 'State';
  stateFocus?: string;
  name: { en: string; kn: string; hi: string };
  ministry: { en: string; kn: string; hi: string };
  subsidyOrBenefit: { en: string; kn: string; hi: string };
  maxLoanLimit: string;
  interestRate: string;
  eligibilitySummary: { en: string; kn: string; hi: string };
  portalUrl: string;
}

export interface SchemeMatch {
  schemeName: string;
  schemeCode: YojanaCode;
  subsidyPercentage: number;
  subsidyAmount: number;
  netLoanRequired: number;
  interestRateAnnual: number;
  tenureMonths: number;
  eligibilityNote: string;
}

export interface AuditSeal {
  audit_id: string;
  sha256_fingerprint: string;
  timestamp: string;
  district: string;
  business_type: string;
  total_budget: number;
  subsidy_amount: number;
  net_loan_required: number;
  dscr: number;
  matched_scheme: string;
  audit_status: string;
  verify_url: string;
  qr_image_data_uri: string;
}

export interface DprReport {
  id: string;
  createdAt: string;
  businessTitle: string;
  sector: string;
  district: string;
  address?: UserAddress;
  category: CategoryOption;
  language: LanguageCode;
  userQuery: string;
  capex: number;
  workingCapital: number;
  totalProjectCost: number;
  ownContribution?: number;
  businessStage?: BusinessStage;
  areaType?: AreaType;
  expectedMonthlyRevenue: number;
  expectedMonthlyExpenses: number;
  expectedMonthlyProfit: number;
  safeMonthlyEmi: number;
  dscr?: number;
  breakEvenMonths: number;
  schemeMatch: SchemeMatch;
  eligibleYojanas?: GovtYojanaInfo[];
  auditSeal?: AuditSeal;
  costBreakdown: CostBreakdownItem[];
  monthlyCashFlow: MonthlyCashFlowPoint[];
  advisorySummary: {
    en: string;
    kn: string;
    hi: string;
  };
  localMarketInsight: {
    en: string;
    kn: string;
    hi: string;
  };
}

export interface AuthSession {
  userId: string;
  role: 'guest' | 'csc_operator';
  authMethod: 'guest' | 'google' | 'mobile_otp' | 'email';
  identifier: string;
  operatorName?: string;
  operatorPhone?: string;
  operatorEmail?: string;
  exp: number;
}

export interface LoginRecordItem {
  id: string;
  user_id: string;
  auth_method: 'guest' | 'google' | 'mobile_otp' | 'email';
  identifier: string;
  role: 'guest' | 'csc_operator';
  user_agent: string;
  logged_in_at: string;
}
