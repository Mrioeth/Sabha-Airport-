export type Language = 'en' | 'ar';

export type MediaSlotKey =
  | 'heroInstallationVideo'
  | 'groundPushInVideo'
  | 'aerialOverviewVideo'
  | 'nightRevealVideo'
  | 'panelFrontTexture'
  | 'panelBackTexture';

export interface MediaSlotConfig {
  key: MediaSlotKey;
  expectedPath: string;
  bundledFallback: string | null;
  accept: string;
  kind: 'video' | 'image';
  label: Record<Language, string>;
  description: Record<Language, string>;
}

export interface PanelHotspotConfig {
  id: 'front-cells' | 'rear-bifacial' | 'aluminum-frame' | 'hybrid-routing';
  index: string;
  anchor3D: [number, number, number];
  cameraPosition: [number, number, number];
  cameraTarget: [number, number, number];
  accent: 'gold' | 'cyan';
  title: Record<Language, string>;
  metric: Record<Language, string>;
  description: Record<Language, string>;
}

export interface EngineeringKpi {
  id: string;
  value: number;
  decimals: number;
  unit: Record<Language, string>;
  label: Record<Language, string>;
  detail: Record<Language, string>;
  accent: 'gold' | 'cyan';
}

export const PROJECT_NUMBERS = {
  totalPanels: 3810,
  systemCapacityMWh: 2.8,
  inverterMWh: 2,
  bessMWh: 8,
  panelLengthM: 2.278,
  panelWidthM: 1.134,
  panelThicknessM: 0.035,
  canopyTiltDeg: 8,
  ledColorTempK: 3500,
  structuralRalCode: 'RAL 7016',
} as const;

export const BUNDLED_ASSETS = {
  // Dedicated Hero Phase 1 installation clip slot (replace with uploaded 001.mp4 when attached)
  heroInstallationVideo: '/assets/aistudio/001.2_4d6523f5.mp4',
  // Dedicated Architectural Showcase aerial overview clip (001.2)
  aerialOverviewVideo: '/assets/aistudio/001.2_4d6523f5.mp4',
  himo9Front: '/assets/aistudio/Hi_MO_9_d9d1451b0d_944e67c5.png',
  himo9Back: '/assets/aistudio/Hi_MO_9_571c378687_83d03d14.png',
  himo9Angle45: '/assets/aistudio/Hi_MO_9_45_ba032e31ea_fd208996.png',
  himo9FrameMacro: '/assets/aistudio/Hi_MO_9_8f7fb3dbfe_f929d2c8.png',
} as const;

export const MEDIA_SLOTS: MediaSlotConfig[] = [
  {
    key: 'heroInstallationVideo',
    expectedPath: '/media/001.mp4',
    bundledFallback: BUNDLED_ASSETS.heroInstallationVideo,
    accept: 'video/mp4,video/webm',
    kind: 'video',
    label: {
      en: 'Hero Canopy Installation',
      ar: 'فيديو تركيب المظلات الرئيسي',
    },
    description: {
      en: 'Scroll-scrubbed aerial assembly sequence (/media/001.mp4)',
      ar: 'مشهد التركيب الجوي المرتبط بالتمرير (/media/001.mp4)',
    },
  },
  {
    key: 'panelFrontTexture',
    expectedPath: '/media/himo9-front.jpg',
    bundledFallback: BUNDLED_ASSETS.himo9Front,
    accept: 'image/jpeg,image/png,image/webp',
    kind: 'image',
    label: {
      en: 'LONGi Hi-MO 9 Front Texture',
      ar: 'نسيج الواجهة الأمامية Hi-MO 9',
    },
    description: {
      en: 'Front monocrystalline N-type cell map (/media/himo9-front.jpg)',
      ar: 'خريطة الخلايا أحادية البلورة الأمامية (/media/himo9-front.jpg)',
    },
  },
  {
    key: 'panelBackTexture',
    expectedPath: '/media/himo9-back.jpg',
    bundledFallback: BUNDLED_ASSETS.himo9Back,
    accept: 'image/jpeg,image/png,image/webp',
    kind: 'image',
    label: {
      en: 'LONGi Hi-MO 9 Rear Bifacial Texture',
      ar: 'نسيج الواجهة الخلفية ثنائية الوجه',
    },
    description: {
      en: 'Bifacial rear glass & busbar map (/media/himo9-back.jpg)',
      ar: 'خريطة الزجاج الخلفي ثنائي الوجه (/media/himo9-back.jpg)',
    },
  },
  {
    key: 'groundPushInVideo',
    expectedPath: '/media/002-push-in.mp4',
    bundledFallback: null,
    accept: 'video/mp4,video/webm',
    kind: 'video',
    label: {
      en: 'Ground-Level Push-In',
      ar: 'مشهد أرضي تحت المظلة',
    },
    description: {
      en: 'Eye-level glide under Y-column canopy (/media/002-push-in.mp4)',
      ar: 'حركة كاميرا أرضية أسفل أعمدة Y (/media/002-push-in.mp4)',
    },
  },
  {
    key: 'aerialOverviewVideo',
    expectedPath: '/media/001-2.mp4',
    bundledFallback: BUNDLED_ASSETS.aerialOverviewVideo,
    accept: 'video/mp4,video/webm',
    kind: 'video',
    label: {
      en: 'Aerial Site Overview',
      ar: 'اللقطة الجوية الشاملة للمطار',
    },
    description: {
      en: 'Full Sebha parking lot aerial pass (/media/001-2.mp4)',
      ar: 'استعراض جوي شامل لمواقف مطار سبها (/media/001-2.mp4)',
    },
  },
  {
    key: 'nightRevealVideo',
    expectedPath: '/media/night-reveal.mp4',
    bundledFallback: null,
    accept: 'video/mp4,video/webm',
    kind: 'video',
    label: {
      en: 'Night Illumination Reveal',
      ar: 'فيديو الإنارة الليلية',
    },
    description: {
      en: 'Nighttime 3500K LED reveal clip (/media/night-reveal.mp4)',
      ar: 'عرض الإنارة الليلية 3500K (/media/night-reveal.mp4)',
    },
  },
];

export const ENGINEERING_KPIS: EngineeringKpi[] = [
  {
    id: 'panels',
    value: PROJECT_NUMBERS.totalPanels,
    decimals: 0,
    unit: { en: 'Panels', ar: 'لوح شمسي' },
    label: { en: 'Total Solar Array', ar: 'إجمالي الألواح الشمسية' },
    detail: {
      en: 'LONGi Hi-MO 9 Bifacial Monocrystalline',
      ar: 'ألواح LONGi Hi-MO 9 ثنائية الوجه أحادية البلورة',
    },
    accent: 'gold',
  },
  {
    id: 'capacity',
    value: PROJECT_NUMBERS.systemCapacityMWh,
    decimals: 1,
    unit: { en: 'MWh', ar: 'ميغاواط/ساعة' },
    label: { en: 'System Capacity & Output', ar: 'السعة الإنتاجية للنظام' },
    detail: {
      en: 'High-irradiance Saharan desert solar yield',
      ar: 'إنتاجية عالية مصممة لإشعاع الصحراء الليبية',
    },
    accent: 'gold',
  },
  {
    id: 'inverter',
    value: PROJECT_NUMBERS.inverterMWh,
    decimals: 0,
    unit: { en: 'MWh', ar: 'ميغاواط/ساعة' },
    label: { en: 'Power Inverter / Transformer', ar: 'محول طاقة مركزي' },
    detail: {
      en: 'Dedicated hybrid power conditioning & distribution',
      ar: 'تحويل وتنظيم الطاقة الهجينة للمواقف والإنارة',
    },
    accent: 'cyan',
  },
  {
    id: 'bess',
    value: PROJECT_NUMBERS.bessMWh,
    decimals: 0,
    unit: { en: 'MWh', ar: 'ميغاواط/ساعة' },
    label: { en: 'Battery Energy Storage (BESS)', ar: 'وحدة تخزين طاقة (BESS)' },
    detail: {
      en: 'Overnight reserve ensuring continuous apron-lot lighting',
      ar: 'تخزين مستدام يضمن استمرارية الإنارة طوال الليل',
    },
    accent: 'cyan',
  },
];

export const PANEL_HOTSPOTS: PanelHotspotConfig[] = [
  {
    id: 'front-cells',
    index: '01',
    anchor3D: [0.22, 0.48, 0.04],
    cameraPosition: [0.65, 0.45, 3.85],
    cameraTarget: [0, 0.05, 0],
    accent: 'gold',
    title: {
      en: 'Front Monocrystalline Cells',
      ar: 'خلايا أحادية البلورة أمامية',
    },
    metric: {
      en: 'N-Type HPBC 2.0 · Desert Rated',
      ar: 'خلايا N-Type · مقاومة للحرارة الصحراوية',
    },
    description: {
      en: 'High-efficiency N-type cell architecture engineered for low temperature coefficient and peak thermal stability under extreme Sebha desert heat.',
      ar: 'بنية خلايا N-type عالية الكفاءة مصممة لتحمل درجات الحرارة الصحراوية القصوى في سبها مع ثبات الأداء الإنتاجي.',
    },
  },
  {
    id: 'rear-bifacial',
    index: '02',
    anchor3D: [-0.24, -0.18, -0.05],
    cameraPosition: [-1.15, 0.25, -3.95],
    cameraTarget: [0, -0.05, 0],
    accent: 'cyan',
    title: {
      en: 'Bifacial Rear Glass',
      ar: 'زجاج خلفي ثنائي الوجه',
    },
    metric: {
      en: 'Dual-Glass Albedo Harvest',
      ar: 'التقاط الأشعة المنعكسة من الإسفلت',
    },
    description: {
      en: 'Captures reflected desert sunlight bouncing off the parking lot asphalt below, delivering additional rear-side bifacial yield throughout the day.',
      ar: 'يلتقط ضوء الشمس المنعكس من أرضية المواقف الإسفلتية لتوليد طاقة إضافية من الوجه الخلفي طوال ساعات النهار.',
    },
  },
  {
    id: 'aluminum-frame',
    index: '03',
    anchor3D: [-0.56, 0.72, 0.03],
    cameraPosition: [-2.35, 0.95, 2.95],
    cameraTarget: [-0.12, 0.18, 0],
    accent: 'gold',
    title: {
      en: 'Anodized Aluminum Frame',
      ar: 'إطار ألمنيوم مؤكسد 35 ملم',
    },
    metric: {
      en: '2.278 × 1.134 × 0.035 m · 8° V-Tilt',
      ar: '2.278 × 1.134 × 0.035 م · ميل V بزاوية 8°',
    },
    description: {
      en: '35mm rigid anodized aluminum structural frame clamped onto symmetric matte dark-grey (RAL 7016) steel Y-columns configured in an 8° butterfly V-roof.',
      ar: 'إطار هيكلي صلب بسماكة 35 ملم مثبت على أعمدة فولاذية متماثلة على شكل Y بلون رمادي داكن مطفي (RAL 7016) وبميل فراشة 8 درجات.',
    },
  },
  {
    id: 'hybrid-routing',
    index: '04',
    anchor3D: [0.36, -0.48, -0.06],
    cameraPosition: [2.05, -0.25, -3.35],
    cameraTarget: [0.08, -0.2, 0],
    accent: 'cyan',
    title: {
      en: 'Hybrid Power Routing',
      ar: 'توجيه الطاقة الهجينة والإنارة',
    },
    metric: {
      en: '3500K Canopy LEDs + 8 MWh BESS',
      ar: 'إنارة LED 3500K + تخزين 8 ميغاواط/ساعة',
    },
    description: {
      en: 'Split IP68 junction architecture feeds integrated 3500K under-canopy LED lighting and routes surplus DC/AC generation via the 2 MWh inverter straight into the 8 MWh BESS.',
      ar: 'توصيلات IP68 مدمجة تغذي مصابيح LED الدافئة (3500K) أسفل المظلات وتوجه فائض الإنتاج عبر محول 2 ميغاواط/ساعة إلى وحدة التخزين 8 ميغاواط/ساعة.',
    },
  },
];

export const COPY = {
  brand: {
    en: 'Sebha Solar Canopy',
    ar: 'مظلات مطار سبها الشمسية',
  },
  nav: {
    overview: { en: 'Overview', ar: 'نظرة عامة' },
    panel3d: { en: 'Hi-MO 9 3D', ar: 'لوح Hi-MO 9' },
    engineering: { en: 'Engineering', ar: 'الهندسة والطاقة' },
    architecture: { en: 'Architecture', ar: 'التصميم المعماري' },
    nightReveal: { en: 'Night Reveal', ar: 'الإنارة الليلية' },
    mediaLoader: { en: 'Media Loader', ar: 'محمّل الوسائط' },
  },
  hero: {
    kicker: {
      en: 'Sebha International Airport · Southern Libya',
      ar: 'مطار سبها الدولي · جنوب ليبيا',
    },
    title: {
      en: 'Sebha International Airport — Hybrid Solar Canopy',
      ar: 'مطار سبها الدولي — المظلات الشمسية الهجينة',
    },
    subtitle: {
      en: 'An autonomous 2.8 MWh desert solar carport paired with 8 MWh battery storage and 3500K architectural lighting.',
      ar: 'منظومة مظلات شمسية هجينة بسعة 2.8 ميغاواط/ساعة مع وحدة تخزين 8 ميغاواط/ساعة وإنارة معمارية متكاملة بقدرة 3500K.',
    },
    scrollCue: {
      en: 'Scroll to Install',
      ar: 'مرّر للأسفل لبدء التركيب',
    },
    phases: {
      p1: { en: '01. Canopy Installation', ar: '01. تركيب المظلات' },
      p2: { en: '02. Optical Transition', ar: '02. الانتقال البصري' },
      p3: { en: '03. LONGi Hi-MO 9 3D', ar: '03. معاينة لوح Hi-MO 9' },
    },
    transitionTitle: {
      en: 'Precision Bifacial Engineering',
      ar: 'هندسة الألواح ثنائية الوجه بدقة عالية',
    },
    transitionSub: {
      en: 'Transitioning from full-site installation to single-module structural inspection',
      ar: 'الانتقال من التركيب الشامل للموقع إلى الفحص الهندسي التفصيلي للوح الواحد',
    },
    studioHeading: {
      en: 'LONGi Hi-MO 9 Bifacial Module',
      ar: 'لوح LONGi Hi-MO 9 ثنائي الوجه',
    },
    studioHint: {
      en: 'Drag to rotate 360° · Select any hotspot to inspect',
      ar: 'اسحب للتدوير 360° · انقر على أي نقطة لاستعراض المواصفات',
    },
    controls: {
      frontView: { en: 'Front', ar: 'الوجه الأمامي' },
      rearView: { en: 'Rear Bifacial', ar: 'الوجه الخلفي' },
      isoView: { en: '3/4 Studio', ar: 'منظور ثلاثي' },
      reset: { en: 'Reset', ar: 'إعادة ضبط' },
      hideControls: { en: 'Hide Controls', ar: 'إخفاء التحكم' },
      showControls: { en: 'Show Controls', ar: 'إظهار التحكم' },
    },
  },
  dashboard: {
    kicker: {
      en: 'Engineering Performance & Hybrid Architecture',
      ar: 'الأداء الهندسي والمنظومة الهجينة',
    },
    title: {
      en: 'Built for Extreme Saharan Irradiance & Night Autonomy',
      ar: 'مصممة لتحمل الإشعاع الصحراوي وتوفير استقلالية ليلية كاملة',
    },
    subtitle: {
      en: 'Every megawatt-hour is engineered exclusively for the carport ecosystem—eliminating grid dependence for parking illumination with zero EV load and no terminal tie-in.',
      ar: 'نظام طاقة مستقل مخصص بالكامل لمظلات المواقف وإنارتها الليلية، دون شواحن سيارات كهربائية ودون خطوط ربط مع مبنى الركاب.',
    },
    flowTitle: {
      en: 'Hybrid Energy Flow Architecture',
      ar: 'مخطط تدفق الطاقة الهجينة',
    },
    modes: {
      day: { en: 'Peak Solar Day', ar: 'ذروة الإنتاج النهاري' },
      dusk: { en: 'Evening Transition', ar: 'فترة الانتقال المسائي' },
      night: { en: 'Night BESS Autonomy', ar: 'التشغيل الليلي من البطاريات' },
    },
    scopeExclusionLabel: {
      en: 'Strict Scope Integrity',
      ar: 'نطاق المشروع الهندسي المحدد',
    },
    scopeExclusionText: {
      en: 'Dedicated Carport Microgrid · Zero EV Chargers · No Power Lines to Terminal Building',
      ar: 'شبكة مستقلة للمظلات فقط · بدون شواحن سيارات كهربائية · بدون خطوط طاقة إلى مبنى الركاب',
    },
  },
  architecture: {
    kicker: {
      en: 'Architectural & Structural Showcase',
      ar: 'الاستعراض المعماري والهيكلي',
    },
    title: {
      en: 'Symmetric Y-Column Geometry & Desert Thermal Shielding',
      ar: 'هندسة أعمدة Y المتماثلة والحماية الحرارية الصحراوية',
    },
    subtitle: {
      en: 'Inspect the eye-level drive aisle experience alongside the full Sebha International Airport aerial footprint.',
      ar: 'استعرض التجربة البصرية على مستوى المركبات إلى جانب اللقطة الجوية الشاملة لمواقف مطار سبها الدولي.',
    },
    tabs: {
      aerial: { en: 'Aerial Overview', ar: 'اللقطة الجوية' },
      ground: { en: 'Ground-Level Push-In', ar: 'الجولة الأرضية تحت المظلة' },
      hardware: { en: 'Module Detail', ar: 'تفاصيل اللوح والإطار' },
    },
    specs: [
      {
        label: { en: 'Structural Coating', ar: 'الطلاء الهيكلي' },
        value: { en: 'Matte Dark Grey RAL 7016', ar: 'رمادي داكن مطفي RAL 7016' },
      },
      {
        label: { en: 'Canopy Profile', ar: 'هندسة السقف' },
        value: { en: '8° Butterfly V-Roof · Symmetric Y-Columns', ar: 'سقف فراشة V بزاوية 8° · أعمدة Y متماثلة' },
      },
      {
        label: { en: 'Electrical Scope', ar: 'النطاق الكهربائي' },
        value: { en: 'Zero EV Chargers · Autonomous Lighting', ar: 'بدون شواحن EV · إنارة ذاتية مستقلة' },
      },
      {
        label: { en: 'Climate Performance', ar: 'الأداء المناخي' },
        value: { en: 'Full Desert Shade · Reduced Cabin Heat', ar: 'تظليل صحراوي كامل · خفض حرارة المركبات' },
      },
    ],
    groundFallbackTitle: {
      en: 'Ready for Ground-Level Push-In Video',
      ar: 'جاهز لعرض الفيديو الأرضي تحت المظلة',
    },
    groundFallbackDesc: {
      en: 'Load /media/002-push-in.mp4 via the Media Loader to play the eye-level canopy glide directly here.',
      ar: 'قم بتحميل ملف /media/002-push-in.mp4 عبر محمّل الوسائط لتشغيل مشهد المرور الأرضي أسفل المظلة مباشرة.',
    },
    loadVideoBtn: {
      en: 'Load Local Video',
      ar: 'تحميل فيديو محلي',
    },
  },
  nightReveal: {
    kicker: {
      en: 'Integrated 3500K Canopy Illumination',
      ar: 'إنارة معمارية مدمجة بدرجة 3500K',
    },
    title: {
      en: 'Solving Nighttime Darkness',
      ar: 'إنارة ذكية ومستدامة ليلاً',
    },
    subtitle: {
      en: 'Powered seamlessly by the 8 MWh Battery Energy Storage System, warm 3500K linear LED luminaires transform the airport parking apron from pitch darkness into a safe, welcoming arrival forecourt.',
      ar: 'بفضل وحدة التخزين بسعة 8 ميغاواط/ساعة، تحوّل مصابيح LED الخطية الدافئة (3500K) ساحة مواقف المطار من الظلام الدامس إلى واجهة استقبال آمنة ومضيئة طوال الليل.',
    },
    beforeLabel: {
      en: 'Before · Unlit Parking Apron',
      ar: 'قبل · ساحة مواقف مظلمة',
    },
    afterLabel: {
      en: 'After · 3500K Hybrid LED Canopy',
      ar: 'بعد · إنارة المظلات الهجينة 3500K',
    },
    sliderHint: {
      en: 'Drag slider to compare unlit tarmac vs. 3500K BESS-powered illumination',
      ar: 'اسحب المؤشر للمقارنة بين الظلام التام والإنارة الليلية 3500K المدعومة بالبطاريات',
    },
    loadNightVideoBtn: {
      en: 'Load night-reveal.mp4',
      ar: 'تحميل فيديو الإنارة الليلية',
    },
    presets: {
      before: { en: 'Unlit Night', ar: 'قبل الإنارة' },
      split: { en: '50 / 50 Split', ar: 'مقارنة 50%' },
      after: { en: 'Lit Canopy', ar: 'بعد الإنارة' },
    },
  },
  mediaDrawer: {
    title: {
      en: 'Live Presentation Media Loader',
      ar: 'محمّل وسائط العرض التقديمي المباشر',
    },
    subtitle: {
      en: 'Drag and drop local .mp4 videos or .jpg/.png textures for instant offline client demos—no redeploy required.',
      ar: 'اسحب وأفلت ملفات الفيديو (.mp4) أو الصور (.jpg/.png) محلياً لتشغيلها فوراً في العروض التقديمية دون إعادة نشر.',
    },
    dropHint: {
      en: 'Drop file here or browse',
      ar: 'أفلت الملف هنا أو اختر من جهازك',
    },
    loadedBadge: {
      en: 'Custom Local File Active',
      ar: 'ملف محلي مفعّل',
    },
    defaultBadge: {
      en: 'Bundled Asset Ready',
      ar: 'ملف افتراضي جاهز',
    },
    awaitingBadge: {
      en: 'Fallback Active · Awaiting File',
      ar: 'وضع بديل · بانتظار الملف',
    },
    resetSlot: {
      en: 'Reset',
      ar: 'استعادة',
    },
    resetAll: {
      en: 'Reset All Media',
      ar: 'استعادة جميع الملفات الافتراضية',
    },
    close: {
      en: 'Close Media Loader',
      ar: 'إغلاق محمّل الوسائط',
    },
  },
  footer: {
    copyright: {
      en: 'Sebha International Airport — Hybrid Solar Carport Presentation',
      ar: 'مطار سبها الدولي — العرض التقديمي لمشروع المظلات الشمسية الهجينة',
    },
    specSummary: {
      en: '3,810 LONGi Hi-MO 9 Panels · 2.8 MWh Capacity · 2 MWh Inverter · 8 MWh BESS',
      ar: '3,810 لوح LONGi Hi-MO 9 · سعة 2.8 ميغاواط/ساعة · محول 2 ميغاواط/ساعة · تخزين 8 ميغاواط/ساعة',
    },
  },
} as const;
