import { AreaType, BusinessStage, CategoryOption, GovtYojanaInfo } from '../types/dpr';

export const COUNTRIES: string[] = ['India'];

export const INDIAN_STATES: string[] = [
  'Karnataka',
  'Andhra Pradesh',
  'Telangana',
  'Tamil Nadu',
  'Maharashtra',
  'Kerala',
  'Gujarat',
  'Rajasthan',
  'Uttar Pradesh',
  'Madhya Pradesh',
  'Bihar',
  'Odisha',
  'West Bengal',
  'Assam',
  'Punjab',
  'Haryana',
  'Jharkhand',
  'Chhattisgarh',
  'Uttarakhand',
  'Himachal Pradesh',
  'Goa',
  'Delhi',
];

export const STATE_DISTRICT_PRESETS: Record<string, string[]> = {
  Karnataka: ['Davangere', 'Harihar', 'Channagiri', 'Jagalur'],
  Maharashtra: ['Pune', 'Nashik', 'Kolhapur', 'Nagpur'],
  'Tamil Nadu': ['Coimbatore', 'Madurai', 'Salem', 'Erode'],
  'Andhra Pradesh': ['Guntur', 'Anantapur', 'Kurnool', 'Vijayawada'],
  Telangana: ['Warangal', 'Nizamabad', 'Karimnagar', 'Khammam'],
  'Uttar Pradesh': ['Lucknow', 'Varanasi', 'Agra', 'Gorakhpur'],
};

export const RECENT_GOVT_YOJANAS: GovtYojanaInfo[] = [
  {
    code: 'PM_VISHWAKARMA',
    badge: 'PM Vishwakarma (Active 2024–26)',
    scope: 'Central',
    name: {
      en: 'PM Vishwakarma Kaushal Samman Yojana',
      kn: 'ಪಿಎಂ ವಿಶ್ವಕರ್ಮ ಕೌಶಲ್ಯ ಸಮ್ಮಾನ್ ಯೋಜನೆ',
      hi: 'पीएम विश्वकर्मा कौशल सम्मान योजना',
    },
    ministry: {
      en: 'Ministry of MSME, Govt. of India',
      kn: 'ಸೂಕ್ಷ್ಮ, ಸಣ್ಣ ಮತ್ತು ಮಧ್ಯಮ ಉದ್ಯಮ ಸಚಿವಾಲಯ, ಭಾರತ ಸರ್ಕಾರ',
      hi: 'सूक्ष्म, लघु एवं मध्यम उद्यम मंत्रालय, भारत सरकार',
    },
    subsidyOrBenefit: {
      en: '5% Concessional Interest + ₹15,000 Toolkit Grant + ₹500/day Training Stipend',
      kn: '5% ರಿಯಾಯಿತಿ ಬಡ್ಡಿ + ₹15,000 ಟೂಲ್‌ಕಿಟ್ ಅನುದಾನ + ₹500/ದಿನ ತರಬೇತಿ ಭತ್ಯೆ',
      hi: '5% रियायती ब्याज + ₹15,000 टूलकिट अनुदान + ₹500/दिन प्रशिक्षण भत्ता',
    },
    maxLoanLimit: '₹3,00,000 (₹1L + ₹2L)',
    interestRate: '5.0% p.a.',
    eligibilitySummary: {
      en: 'Collateral-free credit for traditional artisans, tailors (Darzi), carpenters, blacksmiths, potters, cobblers, and rural craftspeople.',
      kn: 'ಟೈಲರ್‌ಗಳು (ದರ್ಜಿ), ಬಡಗಿಗಳು, ಕುಂಬಾರರು, ಕಮ್ಮಾರರು ಮತ್ತು ಗ್ರಾಮೀಣ ಕುಶಲಕರ್ಮಿಗಳಿಗೆ ಗ್ಯಾರಂಟಿ ರಹಿತ ಸಾಲ.',
      hi: 'दर्जी (टेलर), बढ़ई, लोहार, कुम्हार, मोची और ग्रामीण कारीगरों के लिए बिना गारंटी का ऋण।',
    },
    portalUrl: 'https://pmvishwakarma.gov.in',
  },
  {
    code: 'PMFME',
    badge: 'PMFME Food Processing (2024–26)',
    scope: 'Central',
    name: {
      en: 'PM Formalisation of Micro Food Processing Enterprises (PMFME)',
      kn: 'ಪಿಎಂ ಸೂಕ್ಷ್ಮ ಆಹಾರ ಸಂಸ್ಕರಣಾ ಉದ್ಯಮಗಳ ಯೋಜನೆ (PMFME)',
      hi: 'पीएम सूक्ष्म खाद्य प्रसंस्करण उद्यम औपचारिकीकरण योजना (PMFME)',
    },
    ministry: {
      en: 'Ministry of Food Processing Industries',
      kn: 'ಆಹಾರ ಸಂಸ್ಕರಣಾ ಕೈಗಾರಿಕಾ ಸಚಿವಾಲಯ',
      hi: 'खाद्य प्रसंस्करण उद्योग मंत्रालय',
    },
    subsidyOrBenefit: {
      en: '35% Credit-Linked Capital Subsidy (Up to ₹10 Lakh per unit)',
      kn: '35% ಬಂಡವಾಳ ಸಬ್ಸಿಡಿ (ಪ್ರತಿ ಘಟಕಕ್ಕೆ ₹10 ಲಕ್ಷದವರೆಗೆ)',
      hi: '35% क्रेडिट-लिंक्ड पूंजीगत सब्सिडी (प्रति इकाई ₹10 लाख तक)',
    },
    maxLoanLimit: 'Up to ₹10,00,000 Subsidy',
    interestRate: '9.5% – 10.5% p.a.',
    eligibilitySummary: {
      en: 'Ideal for cold-pressed groundnut oil mills, millet flour units, dairy/paneer processing, masala, papad, and pickle enterprises.',
      kn: 'ಶೇಂಗಾ ಎಣ್ಣೆ ಗಾಣ, ಸಿರಿಧಾನ್ಯ ಹಿಟ್ಟಿನ ಗಿರಣಿ, ಹೈನುಗಾರಿಕೆ ಉತ್ಪನ್ನಗಳು, ಹಪ್ಪಳ ಮತ್ತು ಉಪ್ಪಿನಕಾಯಿ ಘಟಕಗಳಿಗೆ ಸೂಕ್ತವಾಗಿದೆ.',
      hi: 'कोल्ड-प्रेस्ड मूंगफली तेल मिल, मिलेट आटा चक्की, डेयरी प्रसंस्करण, मसाला, पापड़ और अचार इकाइयों के लिए सर्वोत्तम।',
    },
    portalUrl: 'https://pmfme.mofpi.gov.in',
  },
  {
    code: 'PMEGP',
    badge: 'PMEGP Margin Subsidy (Active)',
    scope: 'Central',
    name: {
      en: 'Prime Minister Employment Generation Programme (PMEGP)',
      kn: 'ಪ್ರಧಾನ ಮಂತ್ರಿ ಉದ್ಯೋಗ ಸೃಜನ ಯೋಜನೆ (PMEGP)',
      hi: 'प्रधानमंत्री रोजगार सृजन कार्यक्रम (PMEGP)',
    },
    ministry: {
      en: 'KVIC / Ministry of MSME',
      kn: 'ಕೆವಿಐಸಿ / ಎಂಎಸ್‌ಎಂಇ ಸಚಿವಾಲಯ',
      hi: 'खादी और ग्रामोद्योग आयोग (KVIC)',
    },
    subsidyOrBenefit: {
      en: '25%–35% Subsidy in Rural Areas (15%–25% in Urban Areas)',
      kn: 'ಗ್ರಾಮೀಣ ಪ್ರದೇಶದಲ್ಲಿ 25%–35% ಸಬ್ಸಿಡಿ (ಪಟ್ಟಣದಲ್ಲಿ 15%–25%)',
      hi: 'ग्रामीण क्षेत्रों में 25%–35% सब्सिडी (शहरी क्षेत्रों में 15%–25%)',
    },
    maxLoanLimit: '₹50L Mfg / ₹20L Service',
    interestRate: '10.0% – 11.0% p.a.',
    eligibilitySummary: {
      en: 'Back-ended capital subsidy for new manufacturing & rural service startups; 35% grant for Women, SC/ST, OBC in village areas.',
      kn: 'ಹೊಸ ಉತ್ಪಾದನೆ ಮತ್ತು ಸೇವಾ ಉದ್ಯಮಗಳಿಗೆ ಬಂಡವಾಳ ಸಬ್ಸಿಡಿ; ಗ್ರಾಮೀಣ ಮಹಿಳೆಯರು, SC/ST, OBC ವರ್ಗಕ್ಕೆ 35% ಸಬ್ಸಿಡಿ.',
      hi: 'नए विनिर्माण और सेवा उद्यमों के लिए सब्सिडी; ग्रामीण क्षेत्रों में महिला, SC/ST और OBC को 35% अनुदान।',
    },
    portalUrl: 'https://www.kviconline.gov.in/pmegpeportal',
  },
  {
    code: 'PM_MUDRA',
    badge: 'Mudra Tarun Plus (Budget 2024–25)',
    scope: 'Central',
    name: {
      en: 'Pradhan Mantri Mudra Yojana (Shishu, Kishor, Tarun & Tarun Plus)',
      kn: 'ಪ್ರಧಾನ ಮಂತ್ರಿ ಮುದ್ರಾ ಯೋಜನೆ (ಶಿಶು, ಕಿಶೋರ್, ತರುಣ್ ಪ್ಲಸ್)',
      hi: 'प्रधानमंत्री मुद्रा योजना (शिशु, किशोर, तरुण और तरुण प्लस)',
    },
    ministry: {
      en: 'Ministry of Finance, Govt. of India',
      kn: 'ಹಣಕಾಸು ಸಚಿವಾಲಯ, ಭಾರತ ಸರ್ಕಾರ',
      hi: 'वित्त मंत्रालय, भारत सरकार',
    },
    subsidyOrBenefit: {
      en: 'Collateral-free loans enhanced up to ₹20 Lakh (Tarun Plus category)',
      kn: 'ಗ್ಯಾರಂಟಿ ಇಲ್ಲದೆ ₹20 ಲಕ್ಷದವರೆಗೆ ವಿಸ್ತೃತ ಸಾಲ ಸೌಲಭ್ಯ',
      hi: 'बिना किसी गारंटी के ₹20 लाख तक बढ़ा हुआ व्यवसाय ऋण (तरुण प्लस)',
    },
    maxLoanLimit: '₹50,000 – ₹20,00,000',
    interestRate: '9.5% – 11.5% p.a.',
    eligibilitySummary: {
      en: 'Covers kirana shops, tailoring, small dairy, trading & business expansions with Mudra RuPay working capital card.',
      kn: 'ಕಿರಾಣಿ ಅಂಗಡಿ, ಟೈಲರಿಂಗ್, ಸಣ್ಣ ಹೈನುಗಾರಿಕೆ ಮತ್ತು ವ್ಯಾಪಾರ ವಿಸ್ತರಣೆಗೆ ತ್ವರಿತ ಬ್ಯಾಂಕ್ ಸಾಲ.',
      hi: 'किराना दुकान, सिलाई, डेयरी और मौजूदा व्यवसाय विस्तार के लिए बिना गारंटी का त्वरित बैंक ऋण।',
    },
    portalUrl: 'https://www.udyamimitra.in',
  },
  {
    code: 'LAKHPATI_DIDI',
    badge: 'Lakhpati Didi / DAY-NRLM',
    scope: 'Central',
    name: {
      en: 'Lakhpati Didi & DAY-NRLM Women SHG Enterprise Loan',
      kn: 'ಲಖ್‌ಪತಿ ದೀದಿ ಮತ್ತು ಸಂಜೀವಿನಿ ಸ್ವಸಹಾಯ ಸಂಘ ಸಾಲ ಯೋಜನೆ',
      hi: 'लखपति दीदी और DAY-NRLM महिला SHG उद्यम ऋण',
    },
    ministry: {
      en: 'Ministry of Rural Development',
      kn: 'ಗ್ರಾಮೀಣಾಭಿವೃದ್ಧಿ ಸಚಿವಾಲಯ',
      hi: 'ग्रामीण विकास मंत्रालय',
    },
    subsidyOrBenefit: {
      en: '7% Interest Subvention (Extra 3% rebate on timely SHG repayment)',
      kn: '7% ಬಡ್ಡಿ ರಿಯಾಯಿತಿ (ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಮರುಪಾವತಿಗೆ 3% ಹೆಚ್ಚುವರಿ ರಿಯಾಯಿತಿ)',
      hi: '7% ब्याज अनुदान (समय पर चुकौती पर 3% अतिरिक्त ब्याज छूट)',
    },
    maxLoanLimit: '₹1,00,000 – ₹5,00,000',
    interestRate: '4.0% – 7.0% effective',
    eligibilitySummary: {
      en: 'Supports rural women in Self-Help Groups (SHGs) to build sustainable micro-businesses earning ₹1 Lakh+ annually.',
      kn: 'ಸ್ವಸಹಾಯ ಸಂಘಗಳ (SHG) ಗ್ರಾಮೀಣ ಮಹಿಳೆಯರು ವಾರ್ಷಿಕ ₹1 ಲಕ್ಷಕ್ಕೂ ಹೆಚ್ಚು ಆದಾಯ ಗಳಿಸಲು ವಿಶೇಷ ಬೆಂಬಲ.',
      hi: 'ग्रामीण स्वयं सहायता समूहों (SHG) की महिलाओं को सालाना ₹1 लाख+ आय वाले सूक्ष्म उद्यम शुरू करने में मदद।',
    },
    portalUrl: 'https://nrlm.gov.in',
  },
  {
    code: 'UDYOGINI',
    badge: 'Karnataka State Scheme',
    scope: 'State',
    stateFocus: 'Karnataka',
    name: {
      en: 'Karnataka Udyogini Women Entrepreneurship Scheme',
      kn: 'ಕರ್ನಾಟಕ ಉದ್ಯೋಗಿನಿ ಮಹಿಳಾ ಉದ್ಯಮಶೀಲತಾ ಯೋಜನೆ',
      hi: 'कर्नाटक उद्योगिनी महिला उद्यमिता योजना',
    },
    ministry: {
      en: 'KSWDC, Govt. of Karnataka',
      kn: 'ಕರ್ನಾಟಕ ರಾಜ್ಯ ಮಹಿಳಾ ಅಭಿವೃದ್ಧಿ ನಿಗಮ',
      hi: 'कर्नाटक राज्य महिला विकास निगम',
    },
    subsidyOrBenefit: {
      en: '30% Subsidy (General/OBC) & up to 50% Subsidy (SC/ST) up to ₹3 Lakh',
      kn: 'ಸಾಮಾನ್ಯ/OBC ವರ್ಗಕ್ಕೆ 30% ಮತ್ತು SC/ST ಮಹಿಳೆಯರಿಗೆ 50% ವರೆಗೆ ಸಬ್ಸಿಡಿ',
      hi: 'सामान्य/OBC को 30% और SC/ST महिलाओं को ₹3 लाख तक 50% सब्सिडी',
    },
    maxLoanLimit: '₹3,00,000',
    interestRate: '9.0% – 10.0% p.a.',
    eligibilitySummary: {
      en: 'Dedicated Karnataka subsidy loan for women aged 18–55 starting retail, tailoring, dairy, flour mill, or service enterprises.',
      kn: '18–55 ವರ್ಷದೊಳಗಿನ ಕರ್ನಾಟಕದ ಮಹಿಳೆಯರು ವ್ಯಾಪಾರ, ಟೈಲರಿಂಗ್, ಹೈನುಗಾರಿಕೆ ಅಥವಾ ಸೇವಾ ಘಟಕ ಆರಂಭಿಸಲು ವಿಶೇಷ ಸಬ್ಸಿಡಿ.',
      hi: 'कर्नाटक की 18–55 वर्ष की महिलाओं को सिलाई, डेयरी, दुकान या सेवा व्यवसाय शुरू करने के लिए विशेष राज्य सब्सिडी।',
    },
    portalUrl: 'https://kswdc.karnataka.gov.in',
  },
];

export interface YojanaMatchParams {
  query: string;
  state: string;
  areaType: AreaType;
  category: CategoryOption;
  businessStage: BusinessStage;
  totalBudget: number;
}

export function getMatchingGovtYojanas(params: YojanaMatchParams): GovtYojanaInfo[] {
  const q = params.query.toLowerCase();
  const isFoodOrAgro =
    ['oil', 'groundnut', 'millet', 'flour', 'dairy', 'milk', 'food', 'pickle', 'papad', 'ಶೇಂಗಾ', 'ಎಣ್ಣೆ', 'ರಾಗಿ', 'ಹಾಲು', 'तेल', 'आटा', 'डेयरी'].some(
      (kw) => q.includes(kw),
    );
  const isArtisanOrTailor =
    ['tailor', 'stitch', 'sewing', 'blouse', 'carpenter', 'potter', 'craft', 'ಹೊಲಿಗೆ', 'ಟೈಲರ್', 'सिलाई', 'टेलर'].some(
      (kw) => q.includes(kw),
    );

  const scored = RECENT_GOVT_YOJANAS.filter((yojana) => {
    if (yojana.stateFocus && yojana.stateFocus.toLowerCase() !== params.state.toLowerCase()) {
      return false;
    }
    if (yojana.code === 'UDYOGINI' && params.category !== 'Women') {
      return false;
    }
    if (yojana.code === 'LAKHPATI_DIDI' && params.category !== 'Women') {
      return false;
    }
    return true;
  }).map((yojana) => {
    let score = 0;

    if (yojana.code === 'PMFME') {
      score += isFoodOrAgro ? 40 : 8;
    }
    if (yojana.code === 'PM_VISHWAKARMA') {
      score += isArtisanOrTailor ? 42 : 10;
    }
    if (yojana.code === 'PMEGP') {
      score += params.businessStage === 'new' ? 32 : 10;
      if (params.areaType === 'rural') score += 8;
    }
    if (yojana.code === 'UDYOGINI') {
      score +=
        params.state === 'Karnataka' &&
        params.category === 'Women' &&
        params.totalBudget <= 300000
          ? 36
          : 12;
    }
    if (yojana.code === 'LAKHPATI_DIDI') {
      score += params.category === 'Women' && params.areaType === 'rural' ? 28 : 10;
    }
    if (yojana.code === 'PM_MUDRA') {
      score += params.businessStage === 'existing' ? 38 : 22;
    }

    return { yojana, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.yojana).slice(0, 4);
}
