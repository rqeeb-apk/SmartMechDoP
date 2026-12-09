import { MAIN_PLATFORM_HOST } from './domainRouting';

interface TabSeoEntry {
  tabId: string;
  path: string;
  title: string;
  description: string;
  keywords: string;
}

const TAB_SEO_ENTRIES: TabSeoEntry[] = [
  {
    tabId: 'home',
    path: '/',
    title: 'دكتور الميكاترونكس الذكي | أفضل منصة وموقع تعليمي لمهندسي الميكاترونكس',
    description:
      'أفضل منصة تعليم وموقع تعليمي لمهندسي وطلاب الميكاترونكس: شرح المحاضرات بالذكاء الاصطناعي، مختبر 3D وCircuit Wizard، حل الأسئلة، ومكتبة شاملة من السنة 1 إلى 5.',
    keywords:
      'افضل منصة تعليم, أفضل منصة تعليمية, موقع تعليمي لمهندسي الميكاترونكس, موقع ميكاترونكس, منصة تعليم الميكاترونكس, دكتور الميكاترونكس الذكي',
  },
  {
    tabId: 'lecture_hall',
    path: '/lecture-hall',
    title: 'قاعة المحاضرات وشرح الدروس | موقع تعليمي لمهندسي الميكاترونكس',
    description:
      'افهم محاضرات هندسة الميكاترونكس باللهجة اليمنية على سبورة ذكية متحركة تدعم النصوص والصور وملفات PDF والفيديو.',
    keywords: 'قاعة المحاضرات, اشرح لي, شرح محاضرات ميكاترونكس, موقع تعليمي لمهندسي الميكاترونكس',
  },
  {
    tabId: 'smart_labs',
    path: '/smart-labs',
    title: 'مختبرات الميكاترونكس الذكية 3D و Circuit Wizard | موقع ميكاترونكس',
    description:
      'مختبرات ومعامل محاكاة ثلاثية الأبعاد 3D وCircuit Wizard لطلاب الميكاترونكس من السنة 1 إلى 5: الإلكترونيات، الأردوينو، الروبوتات، الدرونز، والتحكم PLC.',
    keywords: 'مختبر 3D ميكاترونكس, Circuit Wizard, محاكاة دوائر إلكترونية, روبوتات, PLC, Arduino',
  },
  {
    tabId: 'lab_3d',
    path: '/smart-labs',
    title: 'المختبر الواقعي 3D و Circuit Wizard | منصة دكتور الميكاترونكس الذكي',
    description:
      'جرّب الدوائر الكهربائية والإلكترونية والأنظمة الميكانيكية والروبوتات داخل المختبر التفاعلي ثلاثي الأبعاد.',
    keywords: 'المختبر الواقعي 3D, Circuit Wizard, معامل ميكاترونكس',
  },
  {
    tabId: 'doctor_hall',
    path: '/doctor-hall',
    title: 'قاعة الدكتور الذكي | أفضل منصة تعليم الميكاترونكس',
    description:
      'تفاعل مباشرة مع دكتور الميكاترونكس عبر الكاميرا أو الصورة أو الفيديو واحصل على شرح تطبيقي مدعوم بأمثلة هندسية واقعية.',
    keywords: 'قاعة الدكتور الذكي, اسأل دكتور ميكاترونكس, شرح مسائل ميكاترونكس',
  },
  {
    tabId: 'ask_doctor',
    path: '/ask-doctor',
    title: 'اسأل الدكتور مباشرة | موقع دكتور الميكاترونكس الذكي',
    description:
      'أرسل سؤالك الهندسي واستفسر عن المحاضرات والمسائل العلمية مع إرفاق الصور وملفات PDF ومتابعة ردود الدكتور.',
    keywords: 'اسأل الدكتور, تواصل مع دكتور ميكاترونكس, استشارات هندسية',
  },
  {
    tabId: 'solve_questions',
    path: '/solve-questions',
    title: 'حل أسئلتي ونماذج الاختبارات | موقع تعليمي لمهندسي الميكاترونكس',
    description:
      'ارفع ورقة الاختبار أو بنوك الأسئلة لحل حتى 30 سؤالاً دفعة واحدة مع توضيح السبب العلمي لكل إجابة.',
    keywords: 'حل اسئلة ميكاترونكس, نماذج اختبارات هندسة, بنوك اسئلة',
  },
  {
    tabId: 'upload_analyze',
    path: '/upload-analyze',
    title: 'ارفع محاضرتك PDF وذاكر مع الدكتور | منصة دكتور الميكاترونكس الذكي',
    description:
      'ارفع ملف المحاضرة بصيغة PDF أو صور ليقوم الدكتور الذكي بتلخيصه وشرح المعادلات وحل المسائل من داخل المنهج.',
    keywords: 'مذاكرة ملفات PDF, تلخيص محاضرات ميكاترونكس, ارفع وذاكر',
  },
  {
    tabId: 'library',
    path: '/library',
    title: 'المكتبة الهندسية الشاملة (السنة 1 – 5) | موقع ميكاترونكس',
    description:
      'تصفح كتب ومراجع هندسة الميكاترونكس المصنفة من السنة الأولى إلى الخامسة مع إمكانية نقل أي مرجع لقاعة الدكتور للشرح.',
    keywords: 'كتب هندسة ميكاترونكس, مراجع ميكاترونكس, المكتبة الهندسية',
  },
  {
    tabId: 'calculators',
    path: '/calculators',
    title: 'الحاسبات الهندسية المتخصصة | منصة دكتور الميكاترونكس الذكي',
    description:
      'حاسبات دقيقة لقوانين الدوائر الكهربائية والإلكترونيات والقدرة ونسب التروس وعزم المحركات وأنظمة التحكم.',
    keywords: 'حاسبات هندسية, حساب الدوائر الكهربائية, قوانين ميكاترونكس',
  },
  {
    tabId: 'projects',
    path: '/projects',
    title: 'مركز مشاريع الميكاترونكس والتخرج | موقع ميكاترونكس',
    description:
      'أفكار ومخططات ومكونات مشاريع التخرج والمشاريع الفصلية لطلاب وهندسة الميكاترونكس والروبوتات.',
    keywords: 'مشاريع تخرج ميكاترونكس, مشاريع أردوينو, روبوتات',
  },
  {
    tabId: 'quizzes',
    path: '/quizzes',
    title: 'مركز الاختبارات التفاعلية | موقع تعليمي لمهندسي الميكاترونكس',
    description:
      'اختبر مستواك في مواد الميكاترونكس عبر اختبارات تفاعلية بتصحيح فوري وتوضيح للأخطاء العلمية.',
    keywords: 'اختبارات ميكاترونكس, قياس مستوى الهندسة, امتحانات تجريبية',
  },
  {
    tabId: 'community',
    path: '/community',
    title: 'مجتمع مهندسي الميكاترونكس | منصة دكتور الميكاترونكس الذكي',
    description:
      'مساحة نقاش هندسية تجمع طلاب ومهندسي الميكاترونكس لتبادل الخبرات والمشاريع والحلول العلمية.',
    keywords: 'مجتمع مهندسي الميكاترونكس, منتدى طلاب الميكاترونكس',
  },
];

const ENTRY_BY_TAB = new Map<string, TabSeoEntry>(TAB_SEO_ENTRIES.map((e) => [e.tabId, e]));
const ENTRY_BY_PATH = new Map<string, TabSeoEntry>(TAB_SEO_ENTRIES.map((e) => [e.path, e]));

export function getInitialTabFromPath(): string {
  if (typeof window === 'undefined') return 'home';
  const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
  return ENTRY_BY_PATH.get(cleanPath)?.tabId || 'home';
}

function upsertMetaTag(selector: string, attrName: 'name' | 'property', attrValue: string, content: string) {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(selector) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string) {
  if (typeof document === 'undefined') return;
  let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

export function applyTabSeoMetadata(tabId: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const entry = ENTRY_BY_TAB.get(tabId) || TAB_SEO_ENTRIES[0];

  const isKnownMainHost =
    window.location.hostname === MAIN_PLATFORM_HOST ||
    window.location.hostname === `www.${MAIN_PLATFORM_HOST}`;

  const baseOrigin = isKnownMainHost ? `https://${MAIN_PLATFORM_HOST}` : window.location.origin;
  const canonicalUrl = `${baseOrigin}${entry.path === '/' ? '/' : entry.path}`;

  document.title = entry.title;
  upsertCanonical(canonicalUrl);

  upsertMetaTag('meta[name="description"]', 'name', 'description', entry.description);
  upsertMetaTag('meta[name="keywords"]', 'name', 'keywords', entry.keywords);

  upsertMetaTag('meta[property="og:title"]', 'property', 'og:title', entry.title);
  upsertMetaTag('meta[property="og:description"]', 'property', 'og:description', entry.description);
  upsertMetaTag('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);

  upsertMetaTag('meta[name="twitter:title"]', 'name', 'twitter:title', entry.title);
  upsertMetaTag('meta[name="twitter:description"]', 'name', 'twitter:description', entry.description);
  upsertMetaTag('meta[name="twitter:url"]', 'name', 'twitter:url', canonicalUrl);
}

export function syncBrowserPathWithTab(tabId: string): void {
  if (typeof window === 'undefined') return;
  const entry = ENTRY_BY_TAB.get(tabId);
  if (!entry) return;
  const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
  if (currentPath !== entry.path) {
    window.history.replaceState(null, '', entry.path);
  }
}
