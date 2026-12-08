import { useEffect, useRef, useState } from 'react';
import { BatteryCharging, Cpu, LampCeiling, ShieldCheck, Sun } from 'lucide-react';
import { COPY, ENGINEERING_KPIS, Language } from '../config/projectConfig';
import { computeEnergyFlowState, EnergyMode } from '../utils/scrollPhases';

interface EngineeringDashboardProps {
  lang: Language;
}

function AnimatedNumber({
  target,
  decimals,
}: {
  target: number;
  decimals: number;
}) {
  const [display, setDisplay] = useState(target);
  const elRef = useRef<HTMLSpanElement | null>(null);
  const animatedOnceRef = useRef(false);

  useEffect(() => {
    const el = elRef.current;
    if (!el || animatedOnceRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(target);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !animatedOnceRef.current) {
          animatedOnceRef.current = true;
          const duration = 700;
          const start = performance.now();
          const tick = (now: number) => {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            setDisplay(target * eased);
            if (t < 1) {
              requestAnimationFrame(tick);
            } else {
              setDisplay(target);
            }
          };
          requestAnimationFrame(tick);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [target]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString('en-US');

  return (
    <span ref={elRef} className="font-mono-num">
      {formatted}
    </span>
  );
}

export function EngineeringDashboard({ lang }: EngineeringDashboardProps) {
  const [mode, setMode] = useState<EnergyMode>('day');
  const flow = computeEnergyFlowState(mode);

  const solarActive = flow.solarGenerationMW > 0;
  const ledActive = flow.canopyLedLoadMW > 0;
  const bessCharging = flow.bessDirection === 'charging';
  const bessDischarging = flow.bessDirection === 'discharging';

  const modeButtons: { id: EnergyMode; label: string }[] = [
    { id: 'day', label: COPY.dashboard.modes.day[lang] },
    { id: 'dusk', label: COPY.dashboard.modes.dusk[lang] },
    { id: 'night', label: COPY.dashboard.modes.night[lang] },
  ];

  return (
    <section
      id="engineering-dashboard"
      className="relative border-t border-white/10 bg-[#070B14] py-24 sm:py-32 architectural-grid"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl">
          <p className="text-xs sm:text-sm font-semibold text-amber-400">
            {COPY.dashboard.kicker[lang]}
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            {COPY.dashboard.title[lang]}
          </h2>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
            {COPY.dashboard.subtitle[lang]}
          </p>
        </div>

        {/* 4 Exact Engineering KPI Glass Cards */}
        <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {ENGINEERING_KPIS.map((kpi) => {
            const isGold = kpi.accent === 'gold';
            return (
              <article
                key={kpi.id}
                className="glass-panel rounded-2xl p-6 transition-colors hover:border-white/20"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-medium text-slate-400">
                    {kpi.label[lang]}
                  </p>
                </div>

                <div className="mt-4 flex items-baseline gap-2">
                  <span
                    className={`text-4xl font-bold tracking-tight ${
                      isGold ? 'text-amber-400' : 'text-cyan-400'
                    }`}
                  >
                    <AnimatedNumber target={kpi.value} decimals={kpi.decimals} />
                  </span>
                  <span className="text-sm font-semibold text-slate-200">
                    {kpi.unit[lang]}
                  </span>
                </div>

                <div className="mt-4 h-px w-full bg-white/10" aria-hidden="true" />
                <p className="mt-3 text-xs leading-relaxed text-slate-400">
                  {kpi.detail[lang]}
                </p>
              </article>
            );
          })}
        </div>

        {/* Interactive Hybrid Energy Flow Schematic */}
        <div className="mt-12 glass-panel rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="font-display text-xl sm:text-2xl font-semibold text-white">
                {COPY.dashboard.flowTitle[lang]}
              </h3>
              <p className="mt-1 text-xs sm:text-sm text-slate-400">
                {COPY.dashboard.scopeExclusionText[lang]}
              </p>
            </div>

            {/* Operating Scenario Segmented Switch */}
            <div
              role="group"
              aria-label={lang === 'ar' ? 'سيناريو تشغيل الطاقة' : 'Energy operating scenario'}
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-[#070B14]/80 p-1"
            >
              {modeButtons.map((btn) => {
                const active = mode === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => setMode(btn.id)}
                    aria-pressed={active}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? btn.id === 'night'
                          ? 'bg-cyan-500 text-slate-950'
                          : 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Animated SVG Schematic (strictly LTR coordinate system with bilingual labels) */}
          <div className="mt-8 overflow-x-auto" dir="ltr">
            <div className="min-w-[720px]">
              <svg
                viewBox="0 0 960 330"
                className="w-full h-auto"
                role="img"
                aria-label={
                  lang === 'ar'
                    ? 'مخطط تدفق الطاقة من المظلات الشمسية إلى محول 2 ميغاواط لتغذية كامل مطار سبها الدولي وإنارة المظلات 3500K ووحدة التخزين 8 ميغاواط'
                    : 'Hybrid energy flow diagram from Solar Canopies to 2 MWh Inverter supplying Full Sebha International Airport Power, 3500K Canopy LEDs, and 8 MWh Battery Storage'
                }
              >
                <defs>
                  <linearGradient id="goldLine" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#F59E0B" />
                    <stop offset="100%" stopColor="#FBBF24" />
                  </linearGradient>
                  <linearGradient id="cyanLine" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#06B6D4" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>

                {/* Base Connection Conduit Tracks */}
                {/* 1. Solar Canopies -> 2 MWh Inverter */}
                <path
                  d="M 245 145 L 365 145"
                  fill="none"
                  stroke="rgba(148,163,184,0.22)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {solarActive && (
                  <path
                    d="M 245 145 L 365 145"
                    fill="none"
                    stroke="url(#goldLine)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="energy-stream-forward"
                  />
                )}

                {/* 2. 2 MWh Inverter -> Integrated 3500K Canopy LEDs (Upper Branch) */}
                <path
                  d="M 595 120 C 645 120, 645 78, 705 78"
                  fill="none"
                  stroke="rgba(148,163,184,0.22)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {ledActive && (
                  <path
                    d="M 595 120 C 645 120, 645 78, 705 78"
                    fill="none"
                    stroke="url(#goldLine)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className="energy-stream-forward"
                  />
                )}

                {/* 3. 2 MWh Inverter <-> 8 MWh BESS Storage Unit (Lower Branch) */}
                <path
                  d="M 595 170 C 645 170, 645 222, 705 222"
                  fill="none"
                  stroke="rgba(148,163,184,0.22)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
                {(bessCharging || bessDischarging) && (
                  <path
                    d="M 595 170 C 645 170, 645 222, 705 222"
                    fill="none"
                    stroke="url(#cyanLine)"
                    strokeWidth="4"
                    strokeLinecap="round"
                    className={
                      bessCharging ? 'energy-stream-forward' : 'energy-stream-reverse'
                    }
                  />
                )}

                {/* Flow Telemetry Callouts on Conduits */}
                <text
                  x="305"
                  y="130"
                  textAnchor="middle"
                  fill={solarActive ? '#FBBF24' : '#64748B'}
                  fontSize="12"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {flow.solarGenerationMW.toFixed(2)} MW DC
                </text>

                <text
                  x="650"
                  y="62"
                  textAnchor="middle"
                  fill={ledActive ? '#FDE68A' : '#64748B'}
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {ledActive ? `${(flow.canopyLedLoadMW * 1000).toFixed(0)} kW Load` : '0 kW (Day)'}
                </text>

                <text
                  x="648"
                  y="252"
                  textAnchor="middle"
                  fill="#38BDF8"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {bessCharging
                    ? `+${flow.bessFlowMW.toFixed(2)} MW → BESS`
                    : `${Math.abs(flow.bessFlowMW).toFixed(2)} MW ← BESS`}
                </text>

                {/* NODE 1: Solar Canopies */}
                <g transform="translate(20, 80)">
                  <rect
                    width="225"
                    height="130"
                    rx="14"
                    fill="#0D1424"
                    stroke={solarActive ? 'rgba(245,158,11,0.65)' : 'rgba(255,255,255,0.12)'}
                    strokeWidth="1.5"
                  />
                  <text
                    x="18"
                    y="32"
                    fill="#F59E0B"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? '01 · المظلات الشمسية' : '01 · SOLAR CANOPIES'}
                  </text>
                  <text
                    x="18"
                    y="62"
                    fill="#FFFFFF"
                    fontSize="22"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    2.8 MWh
                  </text>
                  <text
                    x="18"
                    y="88"
                    fill="#CBD5E1"
                    fontSize="12"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? '3,810 لوح LONGi Hi-MO 9' : '3,810 LONGi Hi-MO 9 Panels'}
                  </text>
                  <text
                    x="18"
                    y="110"
                    fill="#94A3B8"
                    fontSize="11"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? 'ألواح ثنائية الوجه · ميل 8°' : 'Bifacial Monocrystalline · 8° V-Roof'}
                  </text>
                </g>

                {/* NODE 2: 2 MWh Power Inverter / Transformer */}
                <g transform="translate(365, 80)">
                  <rect
                    width="230"
                    height="130"
                    rx="14"
                    fill="#0D1424"
                    stroke="rgba(6,182,212,0.55)"
                    strokeWidth="1.5"
                  />
                  <text
                    x="18"
                    y="32"
                    fill="#06B6D4"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? '02 · محول الطاقة الهجين' : '02 · POWER INVERTER'}
                  </text>
                  <text
                    x="18"
                    y="62"
                    fill="#FFFFFF"
                    fontSize="22"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    2 MWh
                  </text>
                  <text
                    x="18"
                    y="88"
                    fill="#CBD5E1"
                    fontSize="12"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? 'محول طاقة وتحكم مركزي' : 'Transformer & Hybrid Bus'}
                  </text>
                  <text
                    x="18"
                    y="110"
                    fill="#94A3B8"
                    fontSize="11"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar'
                      ? 'توزيع ثنائي للمطار والمظلات والبطاريات'
                      : 'Full Airport, Canopy & BESS Dispatch'}
                  </text>
                </g>

                {/* NODE 3A: Full Airport Power & Canopy Lighting */}
                <g transform="translate(705, 22)">
                  <rect
                    width="235"
                    height="112"
                    rx="14"
                    fill="#0D1424"
                    stroke={ledActive ? 'rgba(251,191,36,0.75)' : 'rgba(255,255,255,0.12)'}
                    strokeWidth="1.5"
                  />
                  <text
                    x="18"
                    y="30"
                    fill="#FBBF24"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? '03أ · طاقة المطار والإنارة' : '03A · FULL AIRPORT & LIGHTING'}
                  </text>
                  <text
                    x="18"
                    y="57"
                    fill="#FFFFFF"
                    fontSize="16"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? 'كامل المطار والإنارة' : 'Full Airport + 3500K'}
                  </text>
                  <text
                    x="18"
                    y="81"
                    fill="#CBD5E1"
                    fontSize="11.5"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar'
                      ? 'مبنى المطار والمرافق وإنارة المظلات'
                      : 'Terminal, Facilities & Canopy LEDs'}
                  </text>
                  <text
                    x="18"
                    y="100"
                    fill={ledActive ? '#FCD34D' : '#64748B'}
                    fontSize="10.5"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {ledActive
                      ? lang === 'ar'
                        ? 'الحالة: تغذية المطار والإنارة الليلية'
                        : 'Active · Full Airport & Night Lighting'
                      : lang === 'ar'
                      ? 'الحالة: أولوية الشحن النهاري للتخزين'
                      : 'Standby · Solar Priority to BESS'}
                  </text>
                </g>

                {/* NODE 3B: 8 MWh BESS Storage Unit */}
                <g transform="translate(705, 166)">
                  <rect
                    width="235"
                    height="112"
                    rx="14"
                    fill="#0D1424"
                    stroke="rgba(6,182,212,0.65)"
                    strokeWidth="1.5"
                  />
                  <text
                    x="18"
                    y="30"
                    fill="#38BDF8"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? '03ب · وحدة تخزين الطاقة' : '03B · BATTERY STORAGE (BESS)'}
                  </text>
                  <text
                    x="18"
                    y="58"
                    fill="#FFFFFF"
                    fontSize="22"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    8 MWh
                  </text>
                  <text
                    x="18"
                    y="82"
                    fill="#CBD5E1"
                    fontSize="12"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar' ? 'وحدة تخزين احتياطي لكامل المطار' : 'Dedicated Airport Reserve Bank'}
                  </text>
                  <text
                    x="18"
                    y="100"
                    fill="#38BDF8"
                    fontSize="10.5"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {bessCharging
                      ? lang === 'ar'
                        ? 'جاري الشحن من فائض النهار'
                        : 'Charging from Solar Surplus'
                      : lang === 'ar'
                      ? 'تفريغ مستقر لتغذية المطار والإنارة ليلاً'
                      : 'Discharging for Airport & Night Lighting'}
                  </text>
                </g>

                {/* Airport Power Distribution Footnote inside Schematic */}
                <g transform="translate(20, 292)">
                  <line
                    x1="0"
                    y1="0"
                    x2="920"
                    y2="0"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y="24"
                    fill="#94A3B8"
                    fontSize="12"
                    fontFamily="Inter, Cairo, sans-serif"
                  >
                    {lang === 'ar'
                      ? 'توزيع طاقة هجينة لكامل مطار سبها الدولي  ·  إنارة مظلات مدمجة 3500 كلفن  ·  احتياطي تخزين 8 ميغاواط/ساعة'
                      : 'Full Sebha International Airport Power Distribution  ·  Integrated 3500K Canopy LEDs  ·  8 MWh Reserve'}
                  </text>
                </g>
              </svg>
            </div>
          </div>

          {/* Bottom Summary Strip with Crisp Icons */}
          <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/10 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-3">
              <Sun className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              <div className="text-xs">
                <p className="font-semibold text-white">
                  {lang === 'ar' ? 'الإنتاج الشمسي' : 'Solar Harvest'}
                </p>
                <p className="mt-0.5 text-slate-400 font-mono-num">
                  {flow.solarGenerationMW.toFixed(2)} MW
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
              <div className="text-xs">
                <p className="font-semibold text-white">
                  {lang === 'ar' ? 'محول 2 ميغاواط/ساعة' : '2 MWh Inverter Load'}
                </p>
                <p className="mt-0.5 text-slate-400 font-mono-num">
                  {flow.inverterThroughputMW.toFixed(2)} MW
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <LampCeiling className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
              <div className="text-xs">
                <p className="font-semibold text-white">
                  {lang === 'ar' ? 'طاقة المطار وإنارة 3500K' : 'Airport Power & 3500K LEDs'}
                </p>
                <p className="mt-0.5 text-slate-400 font-mono-num">
                  {(flow.canopyLedLoadMW * 1000).toFixed(0)} kW
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <BatteryCharging className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" aria-hidden="true" />
              <div className="text-xs">
                <p className="font-semibold text-white">
                  {lang === 'ar' ? 'وحدة التخزين 8 ميغاواط' : '8 MWh BESS Unit'}
                </p>
                <p className="mt-0.5 text-slate-400 font-mono-num">
                  {flow.bessFlowMW >= 0 ? '+' : ''}
                  {flow.bessFlowMW.toFixed(2)} MW
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-2.5 text-xs text-slate-400">
            <ShieldCheck className="h-4 w-4 shrink-0 text-cyan-400" aria-hidden="true" />
            <span className="font-medium text-slate-300">
              {COPY.dashboard.scopeExclusionLabel[lang]}:
            </span>
            <span>{COPY.dashboard.scopeExclusionText[lang]}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
