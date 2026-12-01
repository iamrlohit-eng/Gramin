import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BadgeCheck,
  CalendarClock,
  Download,
  ExternalLink,
  FileText,
  IndianRupee,
  Landmark,
  LayoutGrid,
  Loader2,
  MapPin,
  MessageCircle,
  PlusCircle,
  Printer,
  ShieldCheck,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BankDprSheet } from '../components/BankDprSheet';
import { useLanguage } from '../context/LanguageContext';
import { SAMPLE_DEMO_REPORT } from '../data/mockDpr';
import { DprReport, LocalApplicantPii } from '../types/dpr';
import { calculateReportDscr, requestReportAuditSeal } from '../utils/auditSealClient';
import { downloadBankDprPdf } from '../utils/dprPdfExport';

function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export const ReportPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { language, t } = useLanguage();

  const [report, setReport] = useState<DprReport | null>(null);
  const [localPii, setLocalPii] = useState<LocalApplicantPii>({
    applicantName: '',
    applicantPhone: '',
  });
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<{ filename: string; url: string } | null>(null);
  const [downloadError, setDownloadError] = useState<string>('');
  const [viewMode, setViewMode] = useState<'dashboard' | 'bank_a4'>('dashboard');

  useEffect(() => {
    return () => {
      if (downloadNotice?.url) {
        window.URL.revokeObjectURL(downloadNotice.url);
      }
    };
  }, [downloadNotice]);

  useEffect(() => {
    // Load local PII strictly from sessionStorage (Zero-Server PII)
    try {
      const piiRaw = window.sessionStorage.getItem('graminartha_local_pii');
      if (piiRaw) {
        setLocalPii(JSON.parse(piiRaw) as LocalApplicantPii);
      }
    } catch {
      // Ignore malformed storage
    }

    if (id === 'sample') {
      setReport(SAMPLE_DEMO_REPORT);
      return;
    }

    try {
      const targetKey = id ? `graminartha_report_${id}` : 'graminartha_report_latest';
      const sessionRaw =
        window.sessionStorage.getItem(targetKey) ||
        window.sessionStorage.getItem('graminartha_report_latest');

      if (sessionRaw) {
        setReport(JSON.parse(sessionRaw) as DprReport);
        return;
      }

      const savedRaw = window.localStorage.getItem('graminartha_saved_reports');
      if (savedRaw) {
        const list = JSON.parse(savedRaw) as DprReport[];
        const found = list.find((item) => item.id === id) || list[0];
        if (found) {
          setReport(found);
          return;
        }
      }
    } catch {
      // Ignore storage errors
    }

    if (id === 'latest') {
      setReport(SAMPLE_DEMO_REPORT);
    } else {
      setReport(null);
    }
  }, [id]);

  // Ensure every viewed report (including Sample Report) has a live registered SHA-256 QR Audit Seal
  useEffect(() => {
    if (!report || report.auditSeal) return;

    const controller = new AbortController();
    requestReportAuditSeal(report, controller.signal).then((seal) => {
      if (!seal || controller.signal.aborted) return;
      setReport((prev) => (prev ? { ...prev, auditSeal: seal } : prev));
    });

    return () => {
      controller.abort();
    };
  }, [report]);

  const formattedDate = useMemo(() => {
    if (!report) return '';
    try {
      return new Date(report.createdAt).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return 'Today';
    }
  }, [report]);

  const formattedAddress = useMemo(() => {
    if (!report) return '';
    if (!report.address) return report.district;
    const parts = [
      report.address.village
        ? report.address.pincode
          ? `${report.address.village} (${report.address.pincode})`
          : report.address.village
        : report.address.pincode
          ? `PIN ${report.address.pincode}`
          : '',
      report.address.district,
      report.address.state,
      report.address.country,
    ].filter(Boolean);
    return parts.join(', ');
  }, [report]);

  const handleDownloadPdf = async () => {
    if (!report) return;
    setIsDownloading(true);
    setDownloadError('');

    try {
      let reportToExport = report;
      if (!reportToExport.auditSeal) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 1500);
        const seal = await requestReportAuditSeal(reportToExport, controller.signal);
        window.clearTimeout(timeoutId);
        if (seal) {
          reportToExport = { ...reportToExport, auditSeal: seal };
          setReport(reportToExport);
        }
      }

      const { filename, blobUrl } = downloadBankDprPdf(reportToExport, localPii, formattedAddress);
      setDownloadNotice({ filename, url: blobUrl });
    } catch {
      setDownloadError('Could not save PDF directly in this browser. Use the Print A4 button next to it.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (!report) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <div className="rounded-[24px] border border-slate-200/80 bg-[#fafafa] p-8 shadow-sm">
          <h1 className="font-editorial text-2xl font-normal text-[#141414]">{t.noReportTitle}</h1>
          <p className="mt-2 text-sm text-slate-600">{t.noReportDesc}</p>
          <Link
            to="/advisor"
            className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-full bg-[#1e1e1e] px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4d6839]"
          >
            {t.goToAdvisorBtn}
          </Link>
        </div>
      </main>
    );
  }

  const displayName = localPii.applicantName || t.guestApplicantFallback;

  const whatsappMessage = encodeURIComponent(
    `${t.brandName} - ${report.businessTitle}\n` +
      `${t.applicantDetailsLabel}: ${displayName}\n` +
      `${t.addressTagLabel}: ${formattedAddress}\n` +
      `${t.kpiTotalCost}: ${formatINR(report.totalProjectCost)}\n` +
      `${t.schemeTitle}: ${report.schemeMatch.schemeName} (${report.schemeMatch.subsidyPercentage}% / ${formatINR(report.schemeMatch.subsidyAmount)})\n` +
      `${t.schemeNetLoan}: ${formatINR(report.schemeMatch.netLoanRequired)}\n` +
      `${t.kpiMonthlyProfit}: ${formatINR(report.expectedMonthlyProfit)} | ${t.kpiSafeEmi}: ${formatINR(report.safeMonthlyEmi)}`
  );

  const advisoryText = report.advisorySummary[language] || report.advisorySummary.en;
  const marketText = report.localMarketInsight[language] || report.localMarketInsight.en;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Top Action Bar (Hidden in Print) */}
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/advisor"
          className="inline-flex min-h-[40px] items-center gap-2 rounded-[9px] border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-[#fafafa] whitespace-nowrap shrink-0"
        >
          <PlusCircle className="h-4 w-4 text-[#627e4a]" aria-hidden="true" />
          <span>{t.createAnotherBtn}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Report format switcher"
            className="inline-flex items-center rounded-[10px] border border-slate-200 bg-[#f4f5f5] p-1"
          >
            <button
              type="button"
              onClick={() => setViewMode('dashboard')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'dashboard'
                  ? 'bg-[#627e4a] text-white shadow-xs'
                  : 'text-slate-700 hover:text-[#141414]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Summary View</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('bank_a4')}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                viewMode === 'bank_a4'
                  ? 'bg-[#627e4a] text-white shadow-xs'
                  : 'text-slate-700 hover:text-[#141414]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Official Bank A4 (JanSamarth)</span>
            </button>
          </div>

          <a
            href={`https://wa.me/?text=${whatsappMessage}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[9px] border border-[#627e4a] bg-white px-4 py-2.5 text-sm font-semibold text-[#4d6839] transition-colors hover:bg-[#627e4a]/10 whitespace-nowrap shrink-0"
          >
            <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.shareWhatsappBtn}</span>
          </a>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloading}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[9px] bg-[#1e1e1e] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#4d6839] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-75"
          >
            {isDownloading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                <span>{t.downloadingPdfBtn}</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.downloadPdfBtn}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            title="Print Official A4 Bank Report"
            aria-label="Print Official A4 Bank Report"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-[#fafafa] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#4d6839]" aria-hidden="true" />
            <span className="hidden sm:inline">Print A4</span>
          </button>
        </div>
      </div>

      {downloadNotice && (
        <div
          role="status"
          className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#627e4a]/30 bg-[#627e4a]/10 px-4 py-2.5 text-xs font-semibold text-[#4d6839]"
        >
          <span>PDF ready: {downloadNotice.filename}</span>
          <a
            href={downloadNotice.url}
            download={downloadNotice.filename}
            className="underline hover:text-[#141414]"
          >
            Save / Open PDF File
          </a>
        </div>
      )}

      {downloadError && (
        <div
          role="alert"
          className="no-print mb-4 rounded-[12px] border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800"
        >
          {downloadError}
        </div>
      )}

      {/* Official Bank A4 Sheet (Visible when Bank A4 tab active AND always used for Print/PDF export) */}
      <div className={viewMode === 'bank_a4' ? 'block' : 'hidden print-only-bank-sheet'}>
        <BankDprSheet report={report} localPii={localPii} formattedAddress={formattedAddress} />
      </div>

      {/* Interactive Fintech Dashboard View */}
      <div className={viewMode === 'dashboard' ? 'no-print' : 'hidden'}>
      {/* Report Document Header */}
      <section className="rounded-[24px] border border-slate-200/80 bg-white p-6 sm:p-8 print-shadow-none">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold tracking-wide text-slate-500">
              {t.reportHeaderLabel} · {report.sector}
            </p>
            <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
              {report.businessTitle}
            </h1>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-slate-600">
              <span>
                <strong className="font-semibold text-slate-900">{t.applicantDetailsLabel}:</strong>{' '}
                {displayName}
                {localPii.applicantPhone ? ` (${localPii.applicantPhone})` : ''}
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-slate-500 shrink-0" aria-hidden="true" />
                <span>{formattedAddress}</span>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                {t.categoryTagLabel}: <strong className="font-medium text-slate-800">{report.category}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                {t.generatedOnLabel}: {formattedDate}
              </span>
            </div>
          </div>

          {/* Sleek Meadow Verified Bankable Report Trust Badge */}
          <div className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-[#627e4a]/25 bg-[#627e4a]/10 px-3.5 py-2 text-xs font-bold text-[#4d6839] whitespace-nowrap">
            <BadgeCheck className="h-4 w-4 text-[#627e4a] shrink-0" aria-hidden="true" />
            <span>{t.verifiedBadge}</span>
          </div>
        </div>

        {/* Cryptographic SHA-256 Audit Seal & Verification QR Code (Visible on Screen & Print PDF) */}
        {report.auditSeal && (
          <div className="mt-5 flex flex-col gap-3 rounded-[14px] border border-[#627e4a]/40 bg-[#627e4a]/8 p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <img
                src={report.auditSeal.qr_image_data_uri}
                width={76}
                height={76}
                alt={`Verification QR for ${report.auditSeal.audit_id}`}
                className="h-[76px] w-[76px] shrink-0 rounded-lg border border-[#627e4a]/25 bg-white p-1"
              />
              <div className="min-w-0 text-xs text-[#2b3c20]">
                <div className="flex flex-wrap items-center gap-1.5 font-bold tracking-wide text-[#4d6839]">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.auditSealTitle}</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-700">
                  {t.auditSealIdLabel}:{' '}
                  <strong className="font-mono text-[#141414]">{report.auditSeal.audit_id}</strong>
                  {' | '}
                  {t.auditSealStatusLabel}:{' '}
                  <strong className="text-[#4d6839]">{report.auditSeal.audit_status}</strong>
                  {' | '}
                  {t.auditSealDscrLabel}:{' '}
                  <strong className="font-mono-nums text-[#141414]">
                    {calculateReportDscr(report).toFixed(2)}x
                  </strong>
                </p>
                <p className="mt-0.5 truncate font-mono text-[10px] text-slate-600">
                  {t.auditSealShaLabel}: {report.auditSeal.sha256_fingerprint.slice(0, 32)}...
                </p>
                <p className="mt-0.5 text-[10px] italic text-slate-500">
                  {t.auditSealScanHint}
                </p>
              </div>
            </div>

            <div className="no-print flex shrink-0 items-center gap-2 self-start sm:self-center">
              <Link
                to={`/verify/${encodeURIComponent(report.auditSeal.audit_id)}`}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[9px] border border-[#627e4a]/35 bg-white px-3 py-1.5 text-xs font-semibold text-[#4d6839] transition-colors hover:bg-[#627e4a]/10 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.auditSealVerifyBtn}</span>
              </Link>
              <a
                href={`/api/v1/verify/${encodeURIComponent(report.auditSeal.audit_id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[36px] items-center justify-center rounded-[9px] bg-[#1e1e1e] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#4d6839]"
                title="Open verification certificate"
                aria-label="Open verification certificate"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}

        {/* 4 Crisp KPI Summary Cards */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[14px] border border-slate-200/80 bg-[#fafafa] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>{t.kpiTotalCost}</span>
              <Wallet className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </div>
            <p className="font-mono-nums mt-2 text-2xl font-bold text-[#141414]">
              {formatINR(report.totalProjectCost)}
            </p>
            <p className="font-mono-nums mt-1 text-xs text-slate-500">
              {formatINR(report.capex)} + {formatINR(report.workingCapital)}
            </p>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#fafafa] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>{t.kpiMonthlyProfit}</span>
              <TrendingUp className="h-4 w-4 text-[#627e4a]" aria-hidden="true" />
            </div>
            <p className="font-mono-nums mt-2 text-2xl font-bold text-[#627e4a]">
              {formatINR(report.expectedMonthlyProfit)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t.kpiCostSplit}</p>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#fafafa] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>{t.kpiSafeEmi}</span>
              <IndianRupee className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </div>
            <p className="font-mono-nums mt-2 text-2xl font-bold text-[#141414]">
              {formatINR(report.safeMonthlyEmi)}
            </p>
            <p className="mt-1 text-xs text-slate-500">{t.kpiEmiNote}</p>
          </div>

          <div className="rounded-[14px] border border-slate-200/80 bg-[#fafafa] p-4">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>{t.kpiBreakEven}</span>
              <CalendarClock className="h-4 w-4 text-slate-500" aria-hidden="true" />
            </div>
            <p className="font-mono-nums mt-2 text-2xl font-bold text-[#141414]">
              {report.breakEvenMonths} {t.monthsUnit}
            </p>
            <p className="mt-1 text-xs text-slate-500">{report.district}</p>
          </div>
        </div>
      </section>

      {/* Scheme Match + Advisory Summary */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 print-break-inside-avoid">
        {/* Highlighted Government Scheme & Subsidy Card */}
        <section className="rounded-[24px] border border-[#627e4a]/30 bg-[#627e4a]/8 p-6 lg:col-span-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#627e4a] text-white">
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#4d6839]">{t.schemeTitle}</p>
              <h2 className="font-display text-lg font-bold text-[#141414]">
                {report.schemeMatch.schemeName}
              </h2>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#627e4a]/20 pt-4">
            <div>
              <p className="text-xs font-medium text-slate-600">{t.schemeSubsidyRate}</p>
              <p className="font-mono-nums mt-1 text-xl font-bold text-[#4d6839]">
                {report.schemeMatch.subsidyPercentage}%
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">{t.schemeSubsidyAmount}</p>
              <p className="font-mono-nums mt-1 text-xl font-bold text-[#4d6839]">
                {formatINR(report.schemeMatch.subsidyAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">{t.schemeNetLoan}</p>
              <p className="font-mono-nums mt-1 text-xl font-bold text-[#141414]">
                {formatINR(report.schemeMatch.netLoanRequired)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-600">{t.schemeInterestTenure}</p>
              <p className="font-mono-nums mt-1 text-sm font-bold text-[#141414]">
                {report.schemeMatch.interestRateAnnual}% p.a. · {report.schemeMatch.tenureMonths}m
              </p>
            </div>
          </div>

          <p className="mt-4 border-t border-[#627e4a]/20 pt-3 text-xs leading-relaxed text-slate-700">
            {report.schemeMatch.eligibilityNote}
          </p>
        </section>

        {/* Simple Vernacular Advisory Box */}
        <section className="rounded-[24px] border border-slate-200/80 bg-white p-6 lg:col-span-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#141414]">{t.advisoryTitle}</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-700">{advisoryText}</p>
          </div>

          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {t.marketInsightTitle}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{marketText}</p>
          </div>
        </section>
      </div>

      {/* Recent Applicable Govt Yojanas Section */}
      {report.eligibleYojanas && report.eligibleYojanas.length > 0 && (
        <section className="mt-6 rounded-[24px] border border-slate-200/80 bg-[#fafafa] p-6 print-break-inside-avoid">
          <div>
            <h2 className="font-display text-lg font-bold text-[#141414]">
              {t.eligibleYojanasReportTitle}
            </h2>
            <p className="mt-1 text-sm text-slate-600">{t.eligibleYojanasReportSub}</p>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            {report.eligibleYojanas.map((yojana) => (
              <div
                key={yojana.code}
                className="flex flex-col justify-between rounded-[16px] border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-md border border-[#627e4a]/25 bg-[#627e4a]/10 px-2 py-0.5 text-[11px] font-bold text-[#4d6839]">
                      {yojana.badge}
                    </span>
                    <span className="font-mono-nums text-[11px] font-semibold text-slate-600">
                      {yojana.interestRate}
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-sm font-bold text-[#141414]">
                    {yojana.name[language]}
                  </h3>
                  <p className="mt-1 text-xs font-semibold text-[#627e4a]">
                    {yojana.subsidyOrBenefit[language]}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {yojana.eligibilitySummary[language]}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px]">
                  <span className="font-mono-nums font-semibold text-slate-700">
                    {yojana.maxLoanLimit}
                  </span>
                  <a
                    href={yojana.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="no-print inline-flex items-center gap-1 font-semibold text-[#4d6839] hover:underline"
                  >
                    <span>{t.yojanaVisitPortal}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Interactive 12-Month Projected Cash Flow & Break-Even Chart */}
      <section className="mt-6 rounded-[24px] border border-slate-200/80 bg-white p-6 print-break-inside-avoid">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">{t.chartTitle}</h2>
          <p className="mt-1 text-sm text-slate-600">{t.chartSubtitle}</p>
        </div>

        <div className="mt-6 h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={report.monthlyCashFlow} margin={{ top: 10, right: 12, left: 4, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val: number) => `₹${Math.round(val / 1000)}k`}
                tick={{ fontSize: 12, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                formatter={(value, name) => [
                  formatINR(Number(value ?? 0)),
                  String(name ?? ''),
                ]}
                contentStyle={{
                  backgroundColor: '#ffffff',
                  borderColor: '#cbd5e1',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
              <Bar
                dataKey="revenue"
                name={t.chartLegendRevenue}
                fill="#627e4a"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="expenses"
                name={t.chartLegendExpense}
                fill="#94a3b8"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Line
                type="monotone"
                dataKey="cumulativeProfit"
                name={t.chartLegendProfit}
                stroke="#141414"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#141414' }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Itemized Project Cost Breakdown Table */}
      <section className="mt-6 rounded-[24px] border border-slate-200/80 bg-white p-6 print-break-inside-avoid">
        <h2 className="font-display text-lg font-bold text-[#141414]">{t.costTableTitle}</h2>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-2.5 pr-4">{t.costItemCol}</th>
                <th className="py-2.5 px-4">{t.costTypeCol}</th>
                <th className="py-2.5 pl-4 text-right">{t.costAmountCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.costBreakdown.map((row) => (
                <tr key={row.item} className="hover:bg-[#fafafa]">
                  <td className="py-3 pr-4 font-medium text-[#141414]">{row.item}</td>
                  <td className="py-3 px-4 text-slate-600">{row.type}</td>
                  <td className="font-mono-nums py-3 pl-4 text-right font-semibold text-[#141414]">
                    {formatINR(row.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 bg-[#fafafa] font-bold text-[#141414]">
                <td className="py-3 pr-4" colSpan={2}>
                  {t.kpiTotalCost}
                </td>
                <td className="font-mono-nums py-3 pl-4 text-right text-[#4d6839]">
                  {formatINR(report.totalProjectCost)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>
      </div>
    </main>
  );
};
