import React, { useState, useEffect } from 'react';
import {
  GraduationCap, Bot, Brain, BookOpen, Lightbulb, Calculator, Wrench,
  FileCheck2, ArrowLeft, CheckCircle2, Moon, Sun, ChevronDown,
  MessageCircle, Bell, Sparkles, Compass, Smartphone, Clock, ShieldCheck
} from 'lucide-react';
import { UserProfile } from '../../types';
import { OFFICIAL_LOGO_URL } from '../../services/storage';
import { fetchAnnouncements, Announcement } from '../../services/announcementsService';
import { StudentAuthModal } from '../StudentProfile/StudentAuthModal';

interface LandingPageProps {
  isDark: boolean;
  setIsDark: (dark: boolean) => void;
  onAuthSuccess: (updatedUser: UserProfile, targetTab?: string) => void;
}

interface LandingServiceItem {
  id: string;
  number: string;
  title: string;
  description: string;
  icon: React.FC<{ className?: string }>;
  image: string;
}

const NINE_CORE_SERVICES: LandingServiceItem[] = [
  {
    id: 'lecture_hall',
    number: '01',
    title: 'قاعة المحاضرات الذكية',
    description: 'شرح تفاعلي بالسبورة الذكية والرسوم التوضيحية والتعليق الصوتي.',
    icon: GraduationCap,
    image: '/assets/theme/card_lecture_hall.png',
  },
  {
    id: 'smart_labs',
    number: '02',
    title: 'المختبر ثلاثي الأبعاد',
    description: 'محاكاة التجارب والأنظمة الكهربائية والروبوتات بتقنية 3D.',
    icon: Bot,
    image: '/assets/theme/card_lab_3d.png',
  },
  {
    id: 'upload_analyze',
    number: '03',
    title: 'الشرح والتلخيص الذكي',
    description: 'رفع ملفات PDF والصور والمحاضرات للحصول على شرح وتلخيص منظم.',
    icon: Brain,
    image: '/assets/promo/promo_upload_analyze_1796668907466.jpg',
  },
  {
    id: 'doctor_hall',
    number: '04',
    title: 'قاعة الدكتور الذكي',
    description: 'مساعد تعليمي يجيب عن الأسئلة ويشرح المفاهيم خطوة بخطوة.',
    icon: ShieldCheck,
    image: '/assets/theme/card_doctor_hall.png',
  },
  {
    id: 'library',
    number: '05',
    title: 'المكتبة الهندسية',
    description: 'كتب ومراجع ومذكرات متخصصة لطلاب هندسة الميكاترونكس.',
    icon: BookOpen,
    image: '/assets/theme/card_library.png',
  },
  {
    id: 'assistant',
    number: '06',
    title: 'المساعد الهندسي الذكي',
    description: 'دعم ذكي لحل المسائل وفهم المعادلات والمفاهيم الهندسية.',
    icon: Lightbulb,
    image: '/assets/theme/card_assistant.png',
  },
  {
    id: 'calculators',
    number: '07',
    title: 'الحاسبات الهندسية',
    description: 'حاسبات دقيقة للعمليات الكهربائية والفيزيائية والميكانيكية.',
    icon: Calculator,
    image: '/assets/theme/card_calculators.png',
  },
  {
    id: 'projects',
    number: '08',
    title: 'المشاريع الهندسية',
    description: 'أفكار ومخططات الروبوتات والأنظمة الذكية ومشاريع Arduino.',
    icon: Wrench,
    image: '/assets/theme/card_projects.png',
  },
  {
    id: 'quizzes',
    number: '09',
    title: 'الاختبارات والتقييم',
    description: 'اختبارات تفاعلية لقياس المستوى وتحديد نقاط القوة والتحسين.',
    icon: FileCheck2,
    image: '/assets/theme/card_quizzes.png',
  },
];

const PLATFORM_ADVANTAGES = [
  'تعليم هندسي مدعوم بالذكاء الاصطناعي.',
  'تبسيط المفاهيم الهندسية المعقدة.',
  'الجمع بين الجانب النظري والتطبيق العملي.',
  'محاكاة التجارب والأنظمة الهندسية.',
  'توفير مصادر تعليمية في مكان واحد.',
  'الوصول إلى الخدمات من الهاتف أو الحاسوب.',
  'توفير الوقت والجهد في التعلم والبحث.',
];

const TARGET_AUDIENCES = [
  {
    num: '01',
    title: 'طلاب السنة الأولى',
    description: 'لبناء أساس علمي قوي في الرياضيات والفيزياء والكهرباء.',
  },
  {
    num: '02',
    title: 'طلاب المستويات المتوسطة',
    description: 'لفهم الدوائر والأنظمة الإلكترونية والميكانيكية والتحكم.',
  },
  {
    num: '03',
    title: 'طلاب المستويات المتقدمة',
    description: 'لتطوير المهارات التطبيقية وتنفيذ المشاريع الهندسية والاستعداد لسوق العمل.',
  },
];

const ONBOARDING_STEPS = [
  'أنشئ حسابك وأدخل بياناتك.',
  'اختر مستواك الدراسي.',
  'فعّل اشتراكك.',
  'ادخل إلى الخدمات التعليمية.',
  'ابدأ التعلم والتطبيق والتدريب.',
];

const PLATFORM_UPDATES = [
  {
    title: 'خدمة اسأل الدكتور والتواصل الأكاديمي المباشر',
    detail: 'إرسال الاستفسارات مع صور المسائل وملفات PDF واستقبال الردود والإشعارات الفورية.',
  },
  {
    title: 'ارفع محاضرتك وذاكر مع الدكتور (PDF & صور)',
    detail: 'قراءة ملفات المقررات وتلخيص القوانين وحل التمارين خطوة بخطوة من نفس الملف.',
  },
  {
    title: 'مختبرات Circuit Wizard والمحاكاة ثلاثية الأبعاد',
    detail: 'تجربة الدوائر الإلكترونية، الأردوينو، الروبوتات، التروس، وأنظمة التحكم PLC.',
  },
  {
    title: 'باقات الاشتراك الفصلية والسنوية المرنة',
    detail: 'توفير باقة الترم الأول وباقة الترم الثاني (6,000 ريال) والاشتراك السنوي (10,000 ريال).',
  },
];

const FAQ_ITEMS = [
  {
    q: 'ما هي منصة الدكتور الذكي للميكاترونكس؟',
    a: 'هي منصة تعليمية وهندسية متكاملة صُممت خصيصاً لطلاب ومهندسي الميكاترونكس من السنة الأولى إلى الخامسة، وتجمع بين الشرح الذكي على سبورة تفاعلية، والمحاكاة الهندسية ثلاثية الأبعاد، والمكتبة والحاسبات الهندسية في بيئة واحدة.',
  },
  {
    q: 'ما الخدمات التي توفرها المنصة؟',
    a: 'توفر المنصة 9 خدمات رئيسية متكاملة: قاعة المحاضرات الذكية، المختبر ثلاثي الأبعاد وCircuit Wizard، الشرح والتلخيص الذكي للملفات، قاعة الدكتور الذكي، المكتبة الهندسية، المساعد الهندسي الذكي، الحاسبات الهندسية، المشاريع الهندسية، والاختبارات والتقييم، بالإضافة إلى خدمة اسأل الدكتور وحل أسئلتي.',
  },
  {
    q: 'هل يمكن استخدام المنصة من الهاتف؟',
    a: 'نعم، المنصة مصممة بالكامل بتجاوب عالٍ لتعمل بسلاسة على الهواتف الذكية والأجهزة اللوحية وأجهزة الكمبيوتر من أي متصفح.',
  },
  {
    q: 'هل تدعم المنصة ملفات PDF والصور؟',
    a: 'نعم، يمكنك رفع ملفات PDF وصور المحاضرات والمسائل والملاحظات في قاعة المحاضرات وخدمة الشرح والتلخيص الذكي وخدمة اسأل الدكتور للحصول على شرح مبسط وتلخيص منظم.',
  },
  {
    q: 'كيف يمكنني الاشتراك؟',
    a: 'يمكنك البدء فوراً بتجربة مجانية لمدة 24 ساعة عبر نموذج إنشاء الحساب دون الحاجة لكود، أو اختيار الباقة المناسبة (الترم الأول أو الثاني بـ 6,000 ريال، أو الاشتراك السنوي بـ 10,000 ريال) وطلب كود التفعيل عبر زر الواتساب المباشر داخل النموذج.',
  },
  {
    q: 'كيف أحصل على المساعدة؟',
    a: 'يمكنك التواصل مباشرة مع الدعم الفني عبر الواتساب على الرقم 967785500075 أو استخدام خدمة اسأل الدكتور وزر الاقتراحات والإبلاغ عن المشاكل بعد تسجيل الدخول.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ isDark, setIsDark, onAuthSuccess }) => {
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [selectedPackageIdx, setSelectedPackageIdx] = useState<number>(2);
  const [pendingTargetTab, setPendingTargetTab] = useState<string | undefined>(undefined);
  const [pendingServiceLabel, setPendingServiceLabel] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState<boolean>(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    fetchAnnouncements()
      .then((list) => setAnnouncements(list.filter((a) => a.is_active)))
      .catch(() => {});
  }, []);

  const scrollToSection = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleStartJourney = (mode: 'login' | 'signup' = 'signup', pkgIdx?: number) => {
    setAuthMode(mode);
    if (typeof pkgIdx === 'number') {
      setSelectedPackageIdx(pkgIdx);
    }
    scrollToSection('auth-box');
  };

  const handleDiscoverService = (service: LandingServiceItem) => {
    setPendingTargetTab(service.id);
    setPendingServiceLabel(service.title);
    scrollToSection('auth-box');
  };

  return (
    <div
      dir="rtl"
      className="min-h-screen bg-[#F8FAFC] dark:bg-[#061121] text-[#0F172A] dark:text-slate-100 font-sans transition-colors duration-200 selection:bg-[#0EA5E9] selection:text-white"
    >
      {/* 1. رأس الصفحة والشعار (One-Row 3-Zone Top Bar) */}
      <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-[#071326]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Brand Zone */}
          <a
            href="#hero"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('hero');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <img
              src={OFFICIAL_LOGO_URL}
              alt="شعار الدكتور الذكي للميكاترونكس اليمنية"
              className="w-9 h-9 rounded-xl object-cover border border-[#0EA5E9]/40"
            />
            <span className="text-sm sm:text-base font-black text-[#0F172A] dark:text-white tracking-tight">
              الدكتور الذكي للميكاترونكس اليمنية
            </span>
          </a>

          {/* Navigation Zone */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#475569] dark:text-slate-300">
            <a
              href="#services"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('services');
              }}
              className="hover:text-[#0EA5E9] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الخدمات
            </a>
            <a
              href="#features"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('features');
              }}
              className="hover:text-[#0EA5E9] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              المميزات
            </a>
            <a
              href="#pricing"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('pricing');
              }}
              className="hover:text-[#0EA5E9] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الاشتراكات
            </a>
            <a
              href="#faq"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('faq');
              }}
              className="hover:text-[#0EA5E9] dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0"
            >
              الأسئلة الشائعة
            </a>
          </nav>

          {/* Primary Action + Optional Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsDark(!isDark)}
              aria-label={isDark ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
              title={isDark ? 'الوضع النهاري' : 'الوضع الليلي'}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-amber-400 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => handleStartJourney('login')}
              className="px-4 py-2 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-black whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              تسجيل الدخول
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 sm:space-y-24 py-8 sm:py-12">
        {/* 2. الواجهة الترحيبية الرئيسية (Hero Section) */}
        <section
          id="hero"
          className="rounded-3xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 sm:p-10 lg:p-12 shadow-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Hero Copy */}
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6 text-right">
              <div className="flex items-center gap-3.5">
                <img
                  src={OFFICIAL_LOGO_URL}
                  alt="شعار منصة الدكتور الذكي للميكاترونكس اليمنية"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover border-2 border-[#0EA5E9]/40 shadow-sm shrink-0"
                />
                <div>
                  <span className="text-sm sm:text-base font-black text-[#0284C7] dark:text-amber-400 block">
                    الدكتور الذكي للميكاترونكس اليمنية
                  </span>
                  <span className="text-xs text-[#64748B] dark:text-slate-400 font-medium">
                    البيئة التعليمية التفاعلية لطلاب الهندسة (السنة 1 – 5)
                  </span>
                </div>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-black text-[#0F172A] dark:text-white leading-[1.22] tracking-tight">
                رحلتك نحو الاحتراف الهندسي تبدأ من هنا
              </h1>

              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed max-w-2xl">
                منصة تعليمية ذكية تجمع بين الذكاء الاصطناعي والمحاكاة الهندسية والتطبيق العملي، لمساعدتك على فهم تخصص الميكاترونكس من الأساسيات حتى الاحتراف.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleStartJourney('signup')}
                  className="px-6 py-3.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 font-black text-sm shadow-md transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer flex items-center gap-2"
                >
                  <span>ابدأ رحلتك التعليمية</span>
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('services')}
                  className="px-6 py-3.5 rounded-xl bg-[#F8FAFC] hover:bg-[#E0F2FE] dark:bg-slate-900 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[#0F172A] dark:text-slate-100 font-bold text-sm transition-colors whitespace-nowrap cursor-pointer"
                >
                  اكتشف خدمات المنصة
                </button>
              </div>
            </div>

            {/* 3D Mechatronics Engineering Visual */}
            <div className="lg:col-span-6 flex items-stretch">
              <div className="w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-[#E0F2FE]/40 dark:bg-slate-900 min-h-[260px] flex items-center justify-center">
                {heroImgFailed ? (
                  <div className="p-8 text-center space-y-3">
                    <Bot className="w-16 h-16 text-[#0EA5E9] mx-auto" />
                    <p className="text-sm font-bold text-[#0F172A] dark:text-white">
                      محاكاة هندسية ثلاثية الأبعاد للروبوتات والدوائر الإلكترونية
                    </p>
                  </div>
                ) : (
                  <img
                    src="/assets/promo/hero_mechatronics_3d_1796850397117.jpg"
                    alt="رسم هندسي ثلاثي الأبعاد للميكاترونكس والروبوتات والدوائر الإلكترونية والذكاء الاصطناعي"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3. صندوق تسجيل الدخول وإنشاء الحساب الحالي */}
        <section id="auth-box" className="scroll-mt-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5 text-right lg:sticky lg:top-24">
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#0EA5E9] dark:text-amber-400 block">
                  بوابة الطالب والتفعيل الفوري
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white leading-snug">
                  ادخل إلى حسابك أو ابدأ تجربتك المجانية الآن
                </h2>
                <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                  سجّل بياناتك الجامعية واحصل على تجربة مجانية لمدة 24 ساعة لاختبار جميع الخدمات، أو فعّل اشتراكك مباشرة عبر كود التفعيل.
                </p>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <Clock className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-white">
                      تجربة مجانية لمدة 24 ساعة
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                      أنشئ حساباً جديداً واضغط زر التجربة المجانية بدون كود للدخول الفوري.
                    </p>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-start gap-3">
                  <MessageCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-black text-[#0F172A] dark:text-white">
                      طلب كود التفعيل عبر الواتساب
                    </h3>
                    <p className="text-xs text-[#475569] dark:text-slate-400 mt-0.5">
                      اختر الباقة المطلوبة وسيرسل النموذج بياناتك تلقائياً إلى الدعم الفني عبر الواتساب.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              <StudentAuthModal
                isOpen={true}
                allowClose={false}
                embedded={true}
                defaultAuthMode={authMode}
                defaultPackageIndex={selectedPackageIdx}
                pendingServiceLabel={pendingServiceLabel}
                onSuccess={(loggedUser) => onAuthSuccess(loggedUser, pendingTargetTab)}
              />
            </div>
          </div>
        </section>

        {/* 4. التعريف بالمنصة */}
        <section
          id="about"
          className="rounded-3xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 sm:p-10 space-y-6"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4 text-right">
              <span className="text-xs font-bold text-[#0284C7] dark:text-cyan-300 block">
                التعريف بالمنصة
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white leading-snug">
                منصة تعليمية هندسية متخصصة لطلاب ومهندسي الميكاترونكس
              </h2>
              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                انطلقت منصة الدكتور الذكي للميكاترونكس اليمنية لتكون المرجع الأكاديمي والتطبيقي الأول الذي يرافق الطالب طوال سنوات الدراسة الجامعية من السنة الأولى حتى مشروع التخرج.
              </p>
              <p className="text-sm sm:text-base text-[#475569] dark:text-slate-300 leading-relaxed">
                بدلاً من تشتت الطالب بين الكتب النظرية والمصادر المتفرقة، توحد المنصة الشرح التفاعلي بالذكاء الاصطناعي، وبيئات المحاكاة ثلاثية الأبعاد، والمكتبة الهندسية، وحل المسائل في مكان واحد سهل الوصول.
              </p>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <span className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 block">
                  5 سنوات
                </span>
                <span className="text-xs font-bold text-[#475569] dark:text-slate-300 block">
                  تغطية كاملة من السنة الأولى إلى الخامسة
                </span>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <span className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-cyan-400 block">
                  9+ خدمات
                </span>
                <span className="text-xs font-bold text-[#475569] dark:text-slate-300 block">
                  شروحات، معامل 3D، حاسبات، ومكتبة شاملة
                </span>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <span className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-emerald-400 block">
                  3D Lab
                </span>
                <span className="text-xs font-bold text-[#475569] dark:text-slate-300 block">
                  محاكاة Circuit Wizard والروبوتات وPLC
                </span>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <span className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 block">
                  24 ساعة
                </span>
                <span className="text-xs font-bold text-[#475569] dark:text-slate-300 block">
                  وصول مستمر وتجربة مجانية فور التسجيل
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. خدمات المنصة التسع */}
        <section id="services" className="scroll-mt-24 space-y-8">
          <div className="max-w-3xl space-y-2 text-right">
            <span className="text-xs font-bold text-[#0EA5E9] dark:text-amber-400 block">
              الخدمات التعليمية والهندسية
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white">
              كل ما يحتاجه مهندس الميكاترونكس في منصة واحدة
            </h2>
            <p className="text-sm text-[#475569] dark:text-slate-300">
              اختر أي خدمة للاطلاع على آلية عملها والانتقال مباشرة إليها داخل المنصة.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
            {NINE_CORE_SERVICES.map((srv) => {
              const Icon = srv.icon;
              return (
                <button
                  key={srv.id}
                  type="button"
                  onClick={() => handleDiscoverService(srv)}
                  className="group w-full aspect-square rounded-2xl sm:rounded-3xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 hover:border-[#0EA5E9] dark:hover:border-amber-400 shadow-sm hover:shadow-md p-3 sm:p-4 lg:p-5 flex flex-col justify-between items-center text-center transition-all duration-200 hover:-translate-y-1 active:scale-[0.97] overflow-hidden cursor-pointer"
                >
                  {/* Top: Service Icon */}
                  <div className="w-10 h-10 sm:w-12 sm:h-12 lg:w-14 lg:h-14 rounded-xl sm:rounded-2xl sky-icon-box flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                    <Icon className="w-5 h-5 sm:w-6 sm:h-6 lg:w-7 lg:h-7" />
                  </div>

                  {/* Middle: Arabic Title & Ultra-Concise Description */}
                  <div className="w-full space-y-1 sm:space-y-1.5 my-auto px-0.5">
                    <h3 className="text-xs sm:text-sm lg:text-base font-black text-[#0F172A] dark:text-white leading-snug line-clamp-1 sm:line-clamp-2">
                      {srv.title}
                    </h3>
                    <p className="text-[10px] sm:text-xs text-[#475569] dark:text-slate-300 leading-snug line-clamp-2 sm:line-clamp-3">
                      {srv.description}
                    </p>
                  </div>

                  {/* Bottom: Compact Discover Action */}
                  <div className="w-full pt-1.5 sm:pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-black text-[#0284C7] dark:text-amber-400 group-hover:text-[#0EA5E9] shrink-0">
                    <span>اكتشف الخدمة</span>
                    <ArrowLeft className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:-translate-x-0.5 transition-transform" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 6. مميزات المنصة — لماذا تختار الدكتور الذكي؟ */}
        <section
          id="features"
          className="scroll-mt-24 rounded-3xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 sm:p-10"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-5 text-right">
              <div className="space-y-2">
                <span className="text-xs font-bold text-[#0EA5E9] dark:text-amber-400 block">
                  قيمة حقيقية للطالب
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white">
                  لماذا تختار الدكتور الذكي؟
                </h2>
                <p className="text-sm text-[#475569] dark:text-slate-300">
                  مصممة بعناية لتختصر ساعات البحث والتشتت وتجعل المذاكرة والتجريب أكثر وضوحاً ومتعة.
                </p>
              </div>

              <ul className="space-y-3">
                {PLATFORM_ADVANTAGES.map((adv, idx) => (
                  <li key={idx} className="flex items-start gap-3 text-sm font-semibold text-[#0F172A] dark:text-slate-200">
                    <CheckCircle2 className="w-5 h-5 text-[#0EA5E9] dark:text-emerald-400 shrink-0 mt-0.5" />
                    <span>{adv}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900">
                <img
                  src="/assets/promo/promo_platform_showcase_1796668908357.jpg"
                  alt="بيئة التعلم الهندسي والمختبر الذكي في منصة الدكتور الذكي للميكاترونكس"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 7. الفئات المستهدفة — لمن صممت المنصة؟ */}
        <section id="audiences" className="space-y-6">
          <div className="max-w-2xl space-y-2 text-right">
            <span className="text-xs font-bold text-[#0EA5E9] dark:text-amber-400 block">
              مسار متكامل لجميع المستويات
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white">
              لمن صممت المنصة؟
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {TARGET_AUDIENCES.map((aud) => (
              <div
                key={aud.num}
                className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-right"
              >
                <span className="text-xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 block">
                  {aud.num}.
                </span>
                <h3 className="text-lg font-black text-[#0F172A] dark:text-white">
                  {aud.title}
                </h3>
                <p className="text-sm text-[#475569] dark:text-slate-300 leading-relaxed">
                  {aud.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 8. خطوات البدء — كيف تبدأ رحلتك؟ */}
        <section
          id="how-to-start"
          className="rounded-3xl bg-[#0F172A] dark:bg-[#091830] text-white p-6 sm:p-10 space-y-8"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5 text-right">
              <span className="text-xs font-bold text-sky-300 dark:text-amber-400 block">
                خطوات واضحة وسريعة
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                كيف تبدأ رحلتك؟
              </h2>
            </div>

            <button
              type="button"
              onClick={() => handleStartJourney('signup')}
              className="self-start sm:self-auto px-5 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-sky-400 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs sm:text-sm font-black whitespace-nowrap cursor-pointer"
            >
              أنشئ حسابك الآن
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {ONBOARDING_STEPS.map((stepText, idx) => (
              <div
                key={idx}
                className="rounded-2xl bg-white/5 border border-white/10 p-5 space-y-3 text-right"
              >
                <span className="w-8 h-8 rounded-lg bg-[#0EA5E9] dark:bg-amber-400 text-white dark:text-slate-950 font-mono font-black text-sm flex items-center justify-center tabular-nums">
                  {idx + 1}
                </span>
                <p className="text-sm font-bold text-slate-100 leading-relaxed">
                  {stepText}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 9. الاشتراكات والتحديثات */}
        <section id="pricing" className="scroll-mt-24 space-y-10">
          <div className="space-y-6">
            <div className="max-w-3xl space-y-2 text-right">
              <span className="text-xs font-bold text-[#0EA5E9] dark:text-amber-400 block">
                خطط الاشتراك المعتمدة
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white">
                الاشتراكات والباقات المتاحة
              </h2>
              <p className="text-sm text-[#475569] dark:text-slate-300">
                اختر الخطة المناسبة لعامك الدراسي مع إمكانية البدء بتجربة مجانية لمدة 24 ساعة قبل التفعيل.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Free Trial */}
              <div className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 text-right">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-[#64748B] dark:text-slate-400 block">
                    للتجربة الفورية
                  </span>
                  <h3 className="text-lg font-black text-[#0F172A] dark:text-white">
                    تجربة مجانية (24 ساعة)
                  </h3>
                  <div className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-cyan-400 pt-1">
                    0 ريال يمني
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                    وصول لاستكشاف خدمات المنصة لمدة 24 ساعة فور إنشاء الحساب بدون كود.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartJourney('signup')}
                  className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-[#0F172A] dark:text-white text-xs font-black transition-colors cursor-pointer"
                >
                  ابدأ التجربة المجانية
                </button>
              </div>

              {/* Term 1 */}
              <div className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 text-right">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-[#64748B] dark:text-slate-400 block">
                    اشتراك فصلي
                  </span>
                  <h3 className="text-lg font-black text-[#0F172A] dark:text-white">
                    باقة الترم الأول
                  </h3>
                  <div className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 pt-1">
                    6,000 ريال يمني
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                    وصول كامل لجميع الشروحات والمختبرات والحاسبات طوال الترم الأول.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartJourney('signup', 0)}
                  className="w-full py-2.5 rounded-xl bg-[#E0F2FE] hover:bg-[#0EA5E9] text-[#0284C7] hover:text-white dark:bg-slate-900 dark:hover:bg-amber-400 dark:text-amber-400 dark:hover:text-slate-950 text-xs font-black transition-colors cursor-pointer"
                >
                  اختر باقة الترم الأول
                </button>
              </div>

              {/* Term 2 */}
              <div className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between gap-5 text-right">
                <div className="space-y-2">
                  <span className="text-xs font-bold text-[#64748B] dark:text-slate-400 block">
                    اشتراك فصلي
                  </span>
                  <h3 className="text-lg font-black text-[#0F172A] dark:text-white">
                    باقة الترم الثاني
                  </h3>
                  <div className="text-2xl font-black font-mono tabular-nums text-[#0EA5E9] dark:text-amber-400 pt-1">
                    6,000 ريال يمني
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                    تغطية شاملة لمواد ومختبرات وخدمات المنصة خلال الترم الثاني.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartJourney('signup', 1)}
                  className="w-full py-2.5 rounded-xl bg-[#E0F2FE] hover:bg-[#0EA5E9] text-[#0284C7] hover:text-white dark:bg-slate-900 dark:hover:bg-amber-400 dark:text-amber-400 dark:hover:text-slate-950 text-xs font-black transition-colors cursor-pointer"
                >
                  اختر باقة الترم الثاني
                </button>
              </div>

              {/* Annual Pass */}
              <div className="rounded-2xl bg-white dark:bg-[#0B192E] border-2 border-[#0EA5E9] dark:border-amber-400 p-6 flex flex-col justify-between gap-5 text-right">
                <div className="space-y-2">
                  <span className="text-xs font-black text-[#0EA5E9] dark:text-amber-400 block">
                    الأكثر توفيراً · عام كامل
                  </span>
                  <h3 className="text-lg font-black text-[#0F172A] dark:text-white">
                    الاشتراك السنوي الشامل
                  </h3>
                  <div className="text-2xl font-black font-mono tabular-nums text-[#0F172A] dark:text-white pt-1">
                    10,000 ريال يمني
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                    وصول شامل لجميع الخدمات والتحديثات على مدار العام بتوفير 2,000 ريال.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleStartJourney('signup', 2)}
                  className="w-full py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0284C7] dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-slate-950 text-xs font-black transition-colors cursor-pointer"
                >
                  اشترك بالباقة السنوية
                </button>
              </div>
            </div>
          </div>

          {/* Updates & Announcements Block */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Latest Platform Feature Additions */}
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-right">
              <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <Sparkles className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">
                  آخر التحديثات والمزايا المضافة
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {PLATFORM_UPDATES.map((upd, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
                  >
                    <h4 className="text-xs font-black text-[#0F172A] dark:text-white">
                      {upd.title}
                    </h4>
                    <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                      {upd.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Announcements & Notices from System */}
            <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-right">
              <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                <Bell className="w-5 h-5 text-[#0EA5E9] dark:text-amber-400" />
                <h3 className="text-base font-black text-[#0F172A] dark:text-white">
                  إشعارات وتنويهات المنصة
                </h3>
              </div>

              <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                {announcements.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 py-6 text-center">
                    لا توجد تنويهات إضافية حالياً.
                  </p>
                ) : (
                  announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-black text-[#0F172A] dark:text-white">
                          {ann.title}
                        </span>
                        <span className="font-mono text-[11px] text-[#0284C7] dark:text-amber-400">
                          {ann.type}
                        </span>
                      </div>
                      <p className="text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                        {ann.content}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 10. الأسئلة الشائعة */}
        <section id="faq" className="scroll-mt-24 space-y-6">
          <div className="max-w-2xl space-y-2 text-right">
            <span className="text-xs font-bold text-[#0EA5E9] dark:text-amber-400 block">
              إجابات واضحة لاستفساراتك
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#0F172A] dark:text-white">
              الأسئلة الشائعة
            </h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl bg-white dark:bg-[#0B192E] border border-slate-200 dark:border-slate-800 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-5 py-4 text-right flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-900/50 transition-colors"
                  >
                    <span className="text-sm font-black text-[#0F172A] dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-[#0EA5E9] dark:text-amber-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-1 text-xs sm:text-sm text-[#475569] dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800/70">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* 11. تذييل الصفحة وبيانات التواصل */}
      <footer className="bg-white dark:bg-[#071326] border-t border-slate-200 dark:border-slate-800 py-8 px-4 sm:px-6 lg:px-8 mt-10">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <img
                src={OFFICIAL_LOGO_URL}
                alt="شعار الدكتور الذكي للميكاترونكس اليمنية"
                className="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
              <div>
                <p className="text-sm font-black text-[#0F172A] dark:text-white">
                  الدكتور الذكي للميكاترونكس اليمنية
                </p>
                <a
                  href="https://dr-mechasmart.online"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-mono text-[#0EA5E9] dark:text-amber-400 hover:underline"
                >
                  dr-mechasmart.online
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs font-bold text-[#475569] dark:text-slate-300">
              <button
                type="button"
                onClick={() => scrollToSection('services')}
                className="hover:text-[#0EA5E9] dark:hover:text-amber-400 cursor-pointer"
              >
                الخدمات
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('features')}
                className="hover:text-[#0EA5E9] dark:hover:text-amber-400 cursor-pointer"
              >
                المميزات
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('pricing')}
                className="hover:text-[#0EA5E9] dark:hover:text-amber-400 cursor-pointer"
              >
                الاشتراكات
              </button>
              <button
                type="button"
                onClick={() => scrollToSection('faq')}
                className="hover:text-[#0EA5E9] dark:hover:text-amber-400 cursor-pointer"
              >
                الأسئلة الشائعة
              </button>
              <a
                href="https://wa.me/967785500075"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <MessageCircle className="w-4 h-4" />
                <span>تواصل عبر واتساب: 967785500075+</span>
              </a>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B] dark:text-slate-400">
            <p className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#0EA5E9]" />
              <span>منصة تعليمية وهندسية متخصصة لطلاب الميكاترونكس</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-[#0EA5E9]" />
              <span>
                جميع الحقوق محفوظة © 2026 لدى{' '}
                <a
                  href="https://rqeebpro.online"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#0EA5E9] dark:text-amber-400 hover:underline"
                >
                  رقيب للبرمجة والتسويق الرقمي
                </a>
              </span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
