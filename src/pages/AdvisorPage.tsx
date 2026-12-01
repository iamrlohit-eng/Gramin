import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ExternalLink,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  Mic,
  MicOff,
  RotateCcw,
  Square,
  Trees,
  Volume2,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  COUNTRIES,
  INDIAN_STATES,
  STATE_DISTRICT_PRESETS,
  getMatchingGovtYojanas,
} from '../data/govtYojanas';
import { generateLocalFallbackDpr } from '../data/mockDpr';
import { requestReportAuditSeal } from '../utils/auditSealClient';
import {
  AreaType,
  BusinessStage,
  CategoryOption,
  DprReport,
  DprRequestPayload,
  LanguageCode,
  LocalApplicantPii,
} from '../types/dpr';

const PRESET_BUDGETS = [50000, 80000, 150000];

interface QuickExampleItem {
  text: string;
  recommendedBudget: number;
}

const QUICK_IDEAS: Record<LanguageCode, QuickExampleItem[]> = {
  en: [
    {
      text: 'ದಾವಣಗೆರೆ ಶೇಂಗಾ ಎಣ್ಣೆ ಘಟಕ (Cold-pressed groundnut oil unit in Davangere)',
      recommendedBudget: 150000,
    },
    {
      text: 'Tailoring & blouse stitching unit with 2 sewing machines',
      recommendedBudget: 80000,
    },
    {
      text: 'Dairy farming unit with 2 high-yield cows',
      recommendedBudget: 150000,
    },
    {
      text: 'Millet flour mill and snacks packaging unit',
      recommendedBudget: 120000,
    },
  ],
  kn: [
    {
      text: 'ದಾವಣಗೆರೆ ಶೇಂಗಾ ಎಣ್ಣೆ ಘಟಕ (Cold-pressed groundnut oil unit in Davangere)',
      recommendedBudget: 150000,
    },
    {
      text: '2 ಹೊಲಿಗೆ ಯಂತ್ರಗಳೊಂದಿಗೆ ಟೈಲರಿಂಗ್ ಮತ್ತು ಬ್ಲೌಸ್ ಸ್ಟಿಚಿಂಗ್ ಘಟಕ',
      recommendedBudget: 80000,
    },
    {
      text: '2 ಅಧಿಕ ಇಳುವರಿ ಹಸುಗಳೊಂದಿಗೆ ಗ್ರಾಮೀಣ ಹೈನುಗಾರಿಕೆ ಘಟಕ',
      recommendedBudget: 150000,
    },
    {
      text: 'ಸಿರಿಧಾನ್ಯ ಹಿಟ್ಟಿನ ಗಿರಣಿ ಮತ್ತು ತಿಂಡಿ ಪ್ಯಾಕಿಂಗ್ ಘಟಕ',
      recommendedBudget: 120000,
    },
  ],
  hi: [
    {
      text: 'ದಾವಣಗೆರೆ ಶೇಂಗಾ ಎಣ್ಣೆ ಘಟಕ (Cold-pressed groundnut oil unit in Davangere)',
      recommendedBudget: 150000,
    },
    {
      text: '2 सिलाई मशीनों के साथ टेलरिंग और ब्लाउज सिलाई इकाई',
      recommendedBudget: 80000,
    },
    {
      text: '2 दुधारू गायों के साथ ग्रामीण डेयरी और दूध आपूर्ति इकाई',
      recommendedBudget: 150000,
    },
    {
      text: 'मिलेट आटा चक्की और नमकीन पैकिंग इकाई',
      recommendedBudget: 120000,
    },
  ],
};

interface SpeechRecognitionEventLike {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [subIndex: number]: {
        transcript: string;
      };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function defaultContributionPctForCategory(cat: CategoryOption): number {
  return cat === 'Women' || cat === 'SC/ST' ? 5 : 10;
}

export const AdvisorPage: React.FC = () => {
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  // Business Idea & Audio Accessibility
  const [userQuery, setUserQuery] = useState('');
  const [isSpeakingGuide, setIsSpeakingGuide] = useState(false);

  // Ordered User Address: Country -> State -> District -> Village & Pincode
  const [country, setCountry] = useState('India');
  const [stateName, setStateName] = useState('Karnataka');
  const [district, setDistrict] = useState('Davangere');
  const [village, setVillage] = useState('');
  const [pincode, setPincode] = useState('');

  // Business Stage & Financial Structuring
  const [businessStage, setBusinessStage] = useState<BusinessStage>('new');
  const [areaType, setAreaType] = useState<AreaType>('rural');
  const [budget, setBudget] = useState<number>(80000);
  const [customBudget, setCustomBudget] = useState<string>('');
  const [category, setCategory] = useState<CategoryOption>('Women');
  const [ownContributionPct, setOwnContributionPct] = useState<number>(5);

  // Local-only PII fields (strictly stored in sessionStorage, never sent in API JSON)
  const [applicantName, setApplicantName] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');

  // Voice Speech API state
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(true);
  const [ttsSupported, setTtsSupported] = useState(true);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    if (!win.SpeechRecognition && !win.webkitSpeechRecognition) {
      setSpeechSupported(false);
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsSupported(false);
    }

    // Pre-fill local PII if already entered in this session
    try {
      const savedPii = window.sessionStorage.getItem('graminartha_local_pii');
      if (savedPii) {
        const parsed = JSON.parse(savedPii) as LocalApplicantPii;
        if (parsed.applicantName) setApplicantName(parsed.applicantName);
        if (parsed.applicantPhone) setApplicantPhone(parsed.applicantPhone);
      }
    } catch {
      // Ignore storage error
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Stop audio guide cleanly if user switches language while listening
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeakingGuide(false);
  }, [language]);

  const toggleAudioGuide = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    if (isSpeakingGuide) {
      window.speechSynthesis.cancel();
      setIsSpeakingGuide(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(t.guideVoiceScript);
    utterance.lang = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    utterance.rate = 0.94;
    utterance.onend = () => setIsSpeakingGuide(false);
    utterance.onerror = () => setIsSpeakingGuide(false);

    setIsSpeakingGuide(true);
    window.speechSynthesis.speak(utterance);
  };

  const toggleVoiceInput = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechSupported(false);
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = language === 'kn' ? 'kn-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.continuous = true;
    recognition.interimResults = true;

    const initialText = userQuery.trim();

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let transcriptChunk = '';
      for (let i = 0; i < event.results.length; i++) {
        transcriptChunk += event.results[i][0].transcript;
      }
      const combined = initialText ? `${initialText} ${transcriptChunk}` : transcriptChunk;
      setUserQuery(combined.trim());
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  const handleStateChange = (nextState: string) => {
    setStateName(nextState);
    const presets = STATE_DISTRICT_PRESETS[nextState];
    if (presets && presets.length > 0) {
      setDistrict(presets[0]);
    } else {
      setDistrict('');
    }
  };

  const handlePincodeChange = (val: string) => {
    const digitsOnly = val.replace(/\D/g, '').slice(0, 6);
    setPincode(digitsOnly);
    if (formError) setFormError('');
  };

  const handleQuickIdeaSelect = (item: QuickExampleItem) => {
    setUserQuery(item.text);
    setFormError('');
    if (PRESET_BUDGETS.includes(item.recommendedBudget)) {
      setBudget(item.recommendedBudget);
      setCustomBudget('');
    } else {
      setBudget(item.recommendedBudget);
      setCustomBudget(String(item.recommendedBudget));
    }
  };

  const handlePresetBudgetSelect = (amount: number) => {
    setBudget(amount);
    setCustomBudget('');
    setFormError('');
  };

  const handleCustomBudgetChange = (val: string) => {
    const clean = val.replace(/\D/g, '');
    setCustomBudget(clean);
    if (clean) {
      setBudget(Number(clean));
    }
  };

  const handleCategorySelect = (nextCategory: CategoryOption) => {
    setCategory(nextCategory);
    setOwnContributionPct(defaultContributionPctForCategory(nextCategory));
  };

  const activeBudget = useMemo(() => {
    const parsed = customBudget ? Number(customBudget) : budget;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }, [budget, customBudget]);

  const ownContributionAmount = useMemo(
    () => Math.round((activeBudget * ownContributionPct) / 100),
    [activeBudget, ownContributionPct],
  );

  const estimatedLoanNeeded = useMemo(
    () => Math.max(0, activeBudget - ownContributionAmount),
    [activeBudget, ownContributionAmount],
  );

  const matchedYojanas = useMemo(
    () =>
      getMatchingGovtYojanas({
        query: userQuery,
        state: stateName,
        areaType,
        category,
        businessStage,
        totalBudget: activeBudget || 80000,
      }),
    [userQuery, stateName, areaType, category, businessStage, activeBudget],
  );

  const districtPresets = STATE_DISTRICT_PRESETS[stateName] || [];

  const handleResetForm = () => {
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeakingGuide(false);
    }

    setUserQuery('');
    setBusinessStage('new');
    setCountry('India');
    setStateName('Karnataka');
    setDistrict('Davangere');
    setVillage('');
    setPincode('');
    setAreaType('rural');
    setBudget(80000);
    setCustomBudget('');
    setCategory('Women');
    setOwnContributionPct(5);
    setApplicantName('');
    setApplicantPhone('');
    setFormError('');
    try {
      window.sessionStorage.removeItem('graminartha_local_pii');
    } catch {
      // Ignore storage error
    }
  };

  const categories: { value: CategoryOption; label: string }[] = [
    { value: 'Women', label: t.catWomen },
    { value: 'SC/ST', label: t.catScSt },
    { value: 'OBC', label: t.catObc },
    { value: 'General', label: t.catGeneral },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedQuery = userQuery.trim();
    if (!trimmedQuery) {
      setFormError(t.ideaRequiredError);
      return;
    }

    if (pincode.trim() && pincode.trim().length !== 6) {
      setFormError(t.pincodeInvalidError);
      return;
    }

    if (!activeBudget || activeBudget < 10000) {
      setFormError(t.budgetInvalidError);
      return;
    }

    setIsSubmitting(true);

    // 1. Privacy-First: Store Name & Phone strictly in local sessionStorage, NEVER in API JSON
    const localPii: LocalApplicantPii = {
      applicantName: applicantName.trim(),
      applicantPhone: applicantPhone.trim(),
    };
    window.sessionStorage.setItem('graminartha_local_pii', JSON.stringify(localPii));

    // 2. Anonymized payload with structured hierarchical address
    const cleanDistrict = district.trim() || 'Davangere';
    const anonymizedPayload: DprRequestPayload = {
      user_query: trimmedQuery,
      language,
      business_stage: businessStage,
      country: country.trim() || 'India',
      state: stateName.trim() || 'Karnataka',
      district: cleanDistrict,
      village: village.trim(),
      pincode: pincode.trim(),
      area_type: areaType,
      total_budget: activeBudget,
      own_contribution: ownContributionAmount,
      loan_required: estimatedLoanNeeded,
      category,
    };

    let reportData: DprReport;

    try {
      const isLocalHttp =
        typeof window !== 'undefined' &&
        window.location.protocol === 'http:' &&
        (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

      if (!isLocalHttp) {
        throw new Error('Use built-in DPR engine');
      }

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 1500);

      const response = await fetch('http://localhost:8000/api/v1/generate-dpr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(anonymizedPayload),
        signal: controller.signal,
      });

      window.clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error('Request rejected');
      }

      const json = (await response.json()) as Partial<DprReport>;
      const fallback = generateLocalFallbackDpr(anonymizedPayload);
      reportData = {
        ...fallback,
        ...json,
        id: 'latest',
      };
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 450));
      reportData = generateLocalFallbackDpr(anonymizedPayload);
    }

    const auditSeal = await requestReportAuditSeal(reportData);
    if (auditSeal) {
      reportData = {
        ...reportData,
        auditSeal,
      };
    }

    window.sessionStorage.setItem('graminartha_report_latest', JSON.stringify(reportData));

    try {
      const existingRaw = window.localStorage.getItem('graminartha_saved_reports');
      const existing: DprReport[] = existingRaw ? JSON.parse(existingRaw) : [];
      const stampedReport: DprReport = {
        ...reportData,
        id: `dpr_${Date.now()}`,
      };
      window.sessionStorage.setItem(
        `graminartha_report_${stampedReport.id}`,
        JSON.stringify(stampedReport),
      );
      const updated = [stampedReport, ...existing].slice(0, 8);
      window.localStorage.setItem('graminartha_saved_reports', JSON.stringify(updated));
    } catch {
      // Ignore localStorage quota issues
    }

    setIsSubmitting(false);
    navigate('/report/latest');
  };

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#fdfdfd] text-[#141414]">
      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* Top Sky-to-Meadow Framed Header matching Overview Color Grading */}
        <div className="relative overflow-hidden rounded-[24px] border border-slate-200/70 bg-gradient-to-b from-[#96c1dc] via-[#c1deee] to-[#dcecf5] p-6 sm:p-8">
          <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
            <svg
              viewBox="0 0 1200 220"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 h-28 w-full"
            >
              <path
                d="M0,130 C260,80 540,160 880,105 C1040,80 1130,98 1200,115 L1200,220 L0,220 Z"
                fill="#88a66e"
                fillOpacity="0.45"
              />
              <path
                d="M0,165 C340,125 720,195 1200,145 L1200,220 L0,220 Z"
                fill="#627e4a"
                fillOpacity="0.55"
              />
            </svg>
          </div>

          <div className="relative z-10 flex flex-col gap-4 rounded-[18px] border border-white/85 bg-white/85 p-5 backdrop-blur-md sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <h1 className="font-editorial text-2xl font-normal tracking-[-0.02em] text-[#111] sm:text-4xl text-balance">
                {t.advisorTitle}
              </h1>
              <p className="mt-1.5 text-sm text-slate-700 sm:text-base">{t.advisorSubtitle}</p>
            </div>

            {ttsSupported && (
              <button
                type="button"
                onClick={toggleAudioGuide}
                aria-pressed={isSpeakingGuide}
                className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                  isSpeakingGuide
                    ? 'border-[#627e4a] bg-[#627e4a] text-white hover:bg-[#4d6839]'
                    : 'border-slate-200 bg-white text-[#151515] hover:border-[#627e4a] hover:bg-[#f4f5f5]'
                }`}
              >
                {isSpeakingGuide ? (
                  <>
                    <Square className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
                    <span>{t.stopGuideBtn}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-4 w-4 shrink-0 text-[#627e4a]" aria-hidden="true" />
                    <span>{t.listenGuideBtn}</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-6">
          {/* Card 1 — Vernacular Business Idea & Voice Intake */}
          <section className="rounded-[24px] border border-slate-200/80 bg-[#fafafa] p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label
                htmlFor="business-idea-input"
                className="font-display text-base font-bold text-[#141414]"
              >
                {t.ideaLabel}
              </label>

              <button
                type="button"
                onClick={toggleVoiceInput}
                disabled={!speechSupported}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-[9px] border px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] disabled:cursor-not-allowed disabled:opacity-50 ${
                  isListening
                    ? 'border-red-600 bg-red-600 text-white hover:bg-red-700 animate-pulse'
                    : 'border-[#627e4a] bg-white text-[#4d6839] hover:bg-[#627e4a] hover:text-white'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.voiceStopBtn}</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.voiceStartBtn}</span>
                  </>
                )}
              </button>
            </div>

            {isListening && (
              <div
                role="status"
                aria-live="polite"
                className="mt-3 flex items-center gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-ping" aria-hidden="true" />
                <span>{t.voiceListeningText}</span>
              </div>
            )}

            {!speechSupported && (
              <p className="mt-2 text-xs text-amber-700">{t.voiceUnsupported}</p>
            )}

            <textarea
              id="business-idea-input"
              rows={3}
              value={userQuery}
              onChange={(e) => {
                setUserQuery(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder={t.ideaPlaceholder}
              className="mt-3 w-full rounded-[12px] border border-slate-200 bg-white px-4 py-3 text-base text-[#141414] placeholder:text-slate-400 focus:border-[#627e4a] focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
            />

            {/* Quick-tap Example Ideas (auto-fills idea + recommended budget) */}
            <div className="mt-4">
              <p className="text-xs font-semibold text-slate-500">{t.quickIdeasLabel}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_IDEAS[language].map((item) => {
                  const isSelected = userQuery.trim() === item.text;
                  return (
                    <button
                      key={item.text}
                      type="button"
                      onClick={() => handleQuickIdeaSelect(item)}
                      className={`min-h-[38px] rounded-[9px] border px-3 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#627e4a] bg-[#627e4a]/10 text-[#4d6839] font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#627e4a]/50 hover:bg-[#627e4a]/5 hover:text-[#4d6839]'
                      }`}
                    >
                      {item.text}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Card 2 — Business Stage, Ordered Address & Financial Structuring */}
          <section className="rounded-[24px] border border-slate-200/80 bg-white p-5 sm:p-7 space-y-6">
            {/* Business Stage Toggle */}
            <div>
              <p className="font-display text-sm font-bold text-[#141414]">{t.businessStageLabel}</p>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setBusinessStage('new')}
                  aria-pressed={businessStage === 'new'}
                  className={`min-h-[44px] rounded-[9px] border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                    businessStage === 'new'
                      ? 'border-[#627e4a] bg-[#627e4a] text-white'
                      : 'border-slate-200 bg-[#fafafa] text-slate-700 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  {t.stageNewBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setBusinessStage('existing')}
                  aria-pressed={businessStage === 'existing'}
                  className={`min-h-[44px] rounded-[9px] border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                    businessStage === 'existing'
                      ? 'border-[#627e4a] bg-[#627e4a] text-white'
                      : 'border-slate-200 bg-[#fafafa] text-slate-700 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  {t.stageExistingBtn}
                </button>
              </div>
            </div>

            {/* Ordered User Address: 1. Country -> 2. State -> 3. District -> 4. Village & Pincode */}
            <div className="border-t border-slate-100 pt-5 space-y-4">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#627e4a] shrink-0" aria-hidden="true" />
                <p className="font-display text-sm font-bold text-[#141414]">
                  {t.addressSectionLabel}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="address-country" className="block text-xs font-semibold text-slate-700">
                    {t.countryLabel}
                  </label>
                  <select
                    id="address-country"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm font-medium text-[#141414] focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="address-state" className="block text-xs font-semibold text-slate-700">
                    {t.stateLabel}
                  </label>
                  <select
                    id="address-state"
                    value={stateName}
                    onChange={(e) => handleStateChange(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm font-medium text-[#141414] focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="address-district" className="block text-xs font-semibold text-slate-700">
                  {t.districtInputLabel}
                </label>

                {districtPresets.length > 0 && (
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {districtPresets.map((item) => {
                      const active = district.trim().toLowerCase() === item.toLowerCase();
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => setDistrict(item)}
                          aria-pressed={active}
                          className={`min-h-[40px] rounded-[9px] border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                            active
                              ? 'border-[#627e4a] bg-[#627e4a] text-white'
                              : 'border-slate-200 bg-[#fafafa] text-slate-700 hover:border-slate-300 hover:bg-white'
                          }`}
                        >
                          {item}
                        </button>
                      );
                    })}
                  </div>
                )}

                <input
                  id="address-district"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder={t.districtPlaceholder}
                  className="mt-2 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm text-[#141414] placeholder:text-slate-400 focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="address-village" className="block text-xs font-semibold text-slate-700">
                    {t.villageLabel}
                  </label>
                  <input
                    id="address-village"
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder={t.villagePlaceholder}
                    className="mt-1.5 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm text-[#141414] placeholder:text-slate-400 focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                  />
                </div>

                <div>
                  <label htmlFor="address-pincode" className="block text-xs font-semibold text-slate-700">
                    {t.pincodeLabel}
                  </label>
                  <input
                    id="address-pincode"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => handlePincodeChange(e.target.value)}
                    placeholder={t.pincodePlaceholder}
                    className="font-mono-nums mt-1.5 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm text-[#141414] placeholder:font-sans placeholder:text-slate-400 focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                  />
                </div>
              </div>

              <div className="pt-1">
                <p className="font-display text-sm font-bold text-[#141414]">{t.areaTypeLabel}</p>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setAreaType('rural')}
                    aria-pressed={areaType === 'rural'}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                      areaType === 'rural'
                        ? 'border-[#627e4a] bg-[#627e4a] text-white'
                        : 'border-slate-200 bg-[#fafafa] text-slate-700 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <Trees className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.areaRuralBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAreaType('urban')}
                    aria-pressed={areaType === 'urban'}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                      areaType === 'urban'
                        ? 'border-[#627e4a] bg-[#627e4a] text-white'
                        : 'border-slate-200 bg-[#fafafa] text-slate-700 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.areaUrbanBtn}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Starting Budget */}
            <div className="border-t border-slate-100 pt-5">
              <p className="font-display text-sm font-bold text-[#141414]">{t.budgetLabel}</p>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                {PRESET_BUDGETS.map((amt) => {
                  const active = !customBudget && budget === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => handlePresetBudgetSelect(amt)}
                      aria-pressed={active}
                      className={`font-mono-nums min-h-[44px] rounded-[9px] border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                        active
                          ? 'border-[#627e4a] bg-[#627e4a] text-white'
                          : 'border-slate-200 bg-[#fafafa] text-slate-800 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}

                <div>
                  <label htmlFor="custom-budget" className="sr-only">
                    {t.customBudgetLabel}
                  </label>
                  <input
                    id="custom-budget"
                    type="text"
                    inputMode="numeric"
                    value={customBudget}
                    onChange={(e) => handleCustomBudgetChange(e.target.value)}
                    placeholder={t.customBudgetPlaceholder}
                    className="font-mono-nums min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm text-[#141414] placeholder:font-sans placeholder:text-slate-400 focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                  />
                </div>
              </div>
            </div>

            {/* Own Contribution Slider */}
            <div className="border-t border-slate-100 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="own-contribution-slider"
                  className="font-display text-sm font-bold text-[#141414]"
                >
                  {t.ownContributionLabel}
                </label>
                <span className="font-mono-nums text-sm font-bold text-[#4d6839]">
                  {ownContributionPct}%
                </span>
              </div>

              <input
                id="own-contribution-slider"
                type="range"
                min={0}
                max={30}
                step={1}
                value={ownContributionPct}
                onChange={(e) => setOwnContributionPct(Number(e.target.value))}
                className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-[#627e4a]"
              />

              <div className="mt-1.5 flex justify-between text-[11px] font-medium text-slate-500 font-mono-nums">
                <span>0%</span>
                <span>10%</span>
                <span>20%</span>
                <span>30%</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#627e4a]/25 bg-[#627e4a]/8 px-4 py-2.5 text-xs sm:text-sm">
                <span className="font-semibold text-slate-800">
                  {t.ownCashLabel}:{' '}
                  <strong className="font-mono-nums text-[#4d6839]">
                    ₹{ownContributionAmount.toLocaleString('en-IN')}
                  </strong>
                </span>
                <span className="hidden text-slate-300 sm:inline" aria-hidden="true">
                  |
                </span>
                <span className="font-semibold text-slate-800">
                  {t.loanNeededLabel}:{' '}
                  <strong className="font-mono-nums text-[#141414]">
                    ₹{estimatedLoanNeeded.toLocaleString('en-IN')}
                  </strong>
                </span>
              </div>
            </div>

            {/* Applicant Category Chips */}
            <div className="border-t border-slate-100 pt-5">
              <p className="font-display text-sm font-bold text-[#141414]">{t.categoryLabel}</p>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {categories.map((cat) => {
                  const active = category === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => handleCategorySelect(cat.value)}
                      aria-pressed={active}
                      className={`min-h-[44px] rounded-[9px] border px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a] ${
                        active
                          ? 'border-[#627e4a] bg-[#627e4a] text-white'
                          : 'border-slate-200 bg-[#fafafa] text-slate-700 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Recent Govt Yojanas Live Matcher */}
          <section className="rounded-[24px] border border-slate-200/80 bg-[#fafafa] p-5 sm:p-7">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#627e4a] text-white">
                <Landmark className="h-4 w-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-base font-bold text-[#141414]">
                  {t.recentYojanasTitle}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {t.recentYojanasSubtitle}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {matchedYojanas.map((yojana) => (
                <article
                  key={yojana.code}
                  className="flex flex-col justify-between rounded-[16px] border border-slate-200 bg-white p-4 transition-colors hover:border-[#627e4a]/50"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-md border border-[#627e4a]/25 bg-[#627e4a]/10 px-2 py-0.5 text-[11px] font-bold text-[#4d6839]">
                        {yojana.badge}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">
                        {yojana.scope === 'State' ? yojana.stateFocus : 'Govt. of India'}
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

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                    <div className="text-slate-700 font-mono-nums">
                      <span className="font-sans font-medium text-slate-500">{t.yojanaLimitLabel}: </span>
                      <strong>{yojana.maxLoanLimit}</strong>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="font-sans font-medium text-slate-500">{t.yojanaInterestLabel}: </span>
                      <strong>{yojana.interestRate}</strong>
                    </div>

                    <a
                      href={yojana.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#4d6839] hover:underline"
                    >
                      <span>{t.yojanaVisitPortal}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Card 3 — Device-Only Privacy Identity Block */}
          <section className="rounded-[24px] border border-slate-200/80 bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#141414]">{t.piiTitle}</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#627e4a]/25 bg-[#627e4a]/10 px-3 py-1 text-xs font-semibold text-[#4d6839]">
                <Lock className="h-3.5 w-3.5 text-[#627e4a]" aria-hidden="true" />
                {t.piiPrivacyBadge}
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{t.piiPrivacyDesc}</p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="applicant-name" className="block text-sm font-medium text-slate-700">
                  {t.applicantNameLabel}
                </label>
                <input
                  id="applicant-name"
                  type="text"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  placeholder={t.applicantNamePlaceholder}
                  className="mt-1.5 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm text-[#141414] placeholder:text-slate-400 focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                />
              </div>

              <div>
                <label htmlFor="applicant-phone" className="block text-sm font-medium text-slate-700">
                  {t.applicantPhoneLabel}
                </label>
                <input
                  id="applicant-phone"
                  type="tel"
                  inputMode="tel"
                  value={applicantPhone}
                  onChange={(e) => setApplicantPhone(e.target.value)}
                  placeholder={t.applicantPhonePlaceholder}
                  className="font-mono-nums mt-1.5 min-h-[44px] w-full rounded-[9px] border border-slate-200 bg-[#fafafa] px-3.5 py-2 text-sm text-[#141414] placeholder:font-sans placeholder:text-slate-400 focus:border-[#627e4a] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#627e4a]/20"
                />
              </div>
            </div>
          </section>

          {formError && (
            <div
              role="alert"
              className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {formError}
            </div>
          )}

          {/* Bottom Action Bar matching Overview CTA aesthetics */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={handleResetForm}
              disabled={isSubmitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[9px] border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-[#fafafa] hover:text-[#141414] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a]"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>{t.resetFormBtn}</span>
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[9px] bg-[#1e1e1e] px-7 py-3.5 text-base font-medium text-white transition-colors hover:bg-[#4d6839] sm:w-auto cursor-pointer disabled:cursor-wait disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#627e4a]"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>{t.generatingBtn}</span>
                </>
              ) : (
                <>
                  <span>{t.generateBtn}</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
