import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CarFront,
  Fuel,
  Info,
  Leaf,
  Sun,
  Trees,
  Zap,
} from 'lucide-react';
import {
  COPY,
  CostScenarioId,
  CurrencyCode,
  IMPACT_CONFIG,
  Language,
} from '../config/projectConfig';
import {
  calculateImpactProjection,
  formatCurrencyCompact,
  formatVolumeCompact,
  YearlyImpactPoint,
} from '../utils/impactCalculations';

interface ImpactSustainabilitySectionProps {
  lang: Language;
}

/**
 * Lightweight requestAnimationFrame interpolator for smooth executive numeric updates.
 * Settles within 240ms and honors prefers-reduced-motion.
 */
function useSmoothNumber(target: number, durationMs = 240): number {
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const from = currentRef.current;
    if (Math.abs(target - from) < 1e-4) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (target - from) * eased;
      currentRef.current = next;
      setDisplay(next);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        currentRef.current = target;
        setDisplay(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

const SCENARIO_ORDER: CostScenarioId[] = ['grid', 'hybrid', 'diesel'];
const HORIZON_PRESETS = [1, 10, 25] as const;

export function ImpactSustainabilitySection({
  lang,
}: ImpactSustainabilitySectionProps) {
  const [scenarioId, setScenarioId] = useState<CostScenarioId>(
    IMPACT_CONFIG.defaultScenario
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    IMPACT_CONFIG.defaultCurrency
  );
  const [years, setYears] = useState<number>(IMPACT_CONFIG.defaultYears);
  const [hoveredYear, setHoveredYear] = useState<number | null>(null);

  const projection = useMemo(
    () => calculateImpactProjection(scenarioId, years),
    [scenarioId, years]
  );

  const activeScenario = IMPACT_CONFIG.costScenarios[scenarioId];

  // Animated display figures (strictly tabular-nums)
  const animatedSavingsUsd = useSmoothNumber(projection.totalSavingsUsd);
  const animatedAnnualSavingsUsd = useSmoothNumber(projection.annualAvgSavingsUsd);
  const animatedCo2Tonnes = useSmoothNumber(projection.totalCo2Tonnes);
  const animatedEnergyGwh = useSmoothNumber(projection.totalEnergyGwh);
  const animatedDieselLiters = useSmoothNumber(projection.totalDieselLiters);
  const animatedTreesPerYear = useSmoothNumber(
    projection.equivalentMatureTreesPerYear
  );
  const animatedCarsPerYear = useSmoothNumber(
    projection.equivalentCarsRemovedPerYear
  );

  // SVG Chart Geometry (LTR coordinate system)
  const chartWidth = 560;
  const chartHeight = 232;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 34;
  const plotW = chartWidth - padLeft - padRight;
  const plotH = chartHeight - padTop - padBottom;

  const maxChartUsd = useMemo(() => {
    const last = projection.yearlySeries[projection.yearlySeries.length - 1];
    const peak = Math.max(
      last.cumulativeSavingsUsd,
      last.cumulativeBenchmarkSpendUsd
    );
    return peak * 1.1;
  }, [projection.yearlySeries]);

  const xForYear = (year: number) =>
    padLeft + ((year - 1) / (IMPACT_CONFIG.maxYears - 1)) * plotW;

  const yForUsd = (usd: number) =>
    padTop + plotH - (usd / Math.max(1, maxChartUsd)) * plotH;

  // Build SVG paths
  const {
    activeLinePath,
    activeAreaPath,
    projectedTailPath,
    benchmarkLinePath,
    yTicks,
  } = useMemo(() => {
    const series = projection.yearlySeries;
    const toPoint = (pt: YearlyImpactPoint, useBenchmark = false) =>
      `${xForYear(pt.year).toFixed(1)},${yForUsd(
        useBenchmark ? pt.cumulativeBenchmarkSpendUsd : pt.cumulativeSavingsUsd
      ).toFixed(1)}`;

    const activeSlice = series.slice(0, years);
    const activeLine =
      activeSlice.length === 1
        ? `M ${padLeft.toFixed(1)},${(padTop + plotH).toFixed(1)} L ${toPoint(
            activeSlice[0]
          )}`
        : `M ${activeSlice.map((pt) => toPoint(pt)).join(' L ')}`;

    const baselineY = (padTop + plotH).toFixed(1);
    const startX =
      activeSlice.length === 1
        ? padLeft.toFixed(1)
        : xForYear(activeSlice[0].year).toFixed(1);
    const endX = xForYear(activeSlice[activeSlice.length - 1].year).toFixed(1);
    const activeArea = `${activeLine} L ${endX},${baselineY} L ${startX},${baselineY} Z`;

    const tailSlice = series.slice(Math.max(0, years - 1));
    const tailLine =
      tailSlice.length > 1
        ? `M ${tailSlice.map((pt) => toPoint(pt)).join(' L ')}`
        : '';

    const benchmarkLine = `M ${series
      .map((pt) => toPoint(pt, true))
      .join(' L ')}`;

    const ticks = [0, 0.33, 0.66, 1].map((ratio) => ({
      usd: maxChartUsd * ratio,
      y: padTop + plotH - ratio * plotH,
    }));

    return {
      activeLinePath: activeLine,
      activeAreaPath: activeArea,
      projectedTailPath: tailLine,
      benchmarkLinePath: benchmarkLine,
      yTicks: ticks,
    };
  }, [projection.yearlySeries, years, maxChartUsd]);

  const inspectedYear = hoveredYear ?? years;
  const inspectedPoint = projection.yearlySeries[inspectedYear - 1];
  const inspectedX = xForYear(inspectedYear);
  const inspectedY = yForUsd(inspectedPoint.cumulativeSavingsUsd);
  const inspectedBenchmarkY = yForUsd(
    inspectedPoint.cumulativeBenchmarkSpendUsd
  );

  // Percentage coordinates for the BiDi-safe HTML chart tooltip overlay
  const tooltipLeftPct = Math.min(
    68,
    Math.max(4, (inspectedX / chartWidth) * 100 - 16)
  );
  const tooltipTopPct = inspectedY > padTop + 85 ? 8 : 12;

  // Radial progress ring geometry for CO2 Lifecycle Share
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset =
    ringCircumference * (1 - Math.min(1, Math.max(0.02, projection.co2LifecycleRatio)));
  const lifecyclePercent = Math.round(projection.co2LifecycleRatio * 100);

  // Benchmark label adjusts cleanly when full diesel is selected
  const benchmarkLabel =
    scenarioId === 'diesel'
      ? lang === 'ar'
        ? 'مرجع الشبكة التجارية (0.11$)'
        : 'GECOL Grid Reference ($0.11)'
      : COPY.impact.financial.legendFossil[lang];

  const yearLabelText =
    years === 1
      ? `${years} ${COPY.impact.controls.yearSingular[lang]}`
      : `${years} ${COPY.impact.controls.yearPlural[lang]}`;

  return (
    <section
      id="impact-savings"
      data-testid="impact-sustainability-section"
      className="relative scroll-mt-16 overflow-hidden border-t border-white/10 bg-[#070B14] py-24 sm:py-32"
    >
      {/* Subtle architectural ambient wash (restrained 10% accent budget) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            'radial-gradient(ellipse 46% 36% at 18% 24%, rgba(245,158,11,0.09), transparent 70%), radial-gradient(ellipse 44% 36% at 84% 28%, rgba(16,185,129,0.09), transparent 70%)',
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="max-w-3xl">
          <p className="text-xs sm:text-sm font-semibold text-emerald-400">
            {COPY.impact.kicker[lang]}
          </p>
          <h2 className="mt-3 font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
            {COPY.impact.title[lang]}
          </h2>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-300">
            {COPY.impact.subtitle[lang]}
          </p>
        </div>

        {/* TOP CONTROL BAR (Frosted Glass Interactive Toolbar) */}
        <div className="mt-10 glass-panel rounded-2xl p-4 sm:p-5">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
            {/* 1. Scenario Toggle (3 Tabs) */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-400">
                {COPY.impact.controls.scenarioLabel[lang]}
              </span>
              <div
                role="tablist"
                aria-label={COPY.impact.controls.scenarioLabel[lang]}
                className="grid grid-cols-3 sm:inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#070B14]/85 p-1"
              >
                {SCENARIO_ORDER.map((id) => {
                  const item = IMPACT_CONFIG.costScenarios[id];
                  const active = scenarioId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setScenarioId(id)}
                      className={`rounded-lg px-2 py-2 sm:px-3.5 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                        active
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {item.shortLabel[lang]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Currency Toggle (USD / LYD) */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-400">
                {COPY.impact.controls.currencyLabel[lang]}
              </span>
              <div
                role="group"
                aria-label={COPY.impact.controls.currencyLabel[lang]}
                className="inline-flex w-fit items-center gap-1 rounded-xl border border-white/10 bg-[#070B14]/85 p-1"
              >
                {(['USD', 'LYD'] as const).map((code) => {
                  const active = currency === code;
                  const label = code === 'USD' ? 'USD ($)' : 'LYD (د.ل)';
                  return (
                    <button
                      key={code}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCurrency(code)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        active
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Time Horizon Slider + Quick Presets */}
            <div className="flex flex-1 flex-col gap-2 xl:max-w-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <label
                    htmlFor="impact-horizon-slider"
                    className="text-xs font-medium text-slate-400"
                  >
                    {COPY.impact.controls.horizonLabel[lang]}
                  </label>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span
                    data-testid="impact-horizon-value"
                    className="font-mono-num text-xs font-semibold text-amber-300 whitespace-nowrap"
                  >
                    {yearLabelText}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {HORIZON_PRESETS.map((preset) => {
                    const active = years === preset;
                    const presetLabel =
                      preset === 1
                        ? `1 ${COPY.impact.controls.yrShort[lang]}`
                        : `${preset} ${COPY.impact.controls.yrsShort[lang]}`;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setYears(preset);
                          setHoveredYear(null);
                        }}
                        aria-pressed={active}
                        className={`rounded-md px-2 py-1 font-mono-num text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                          active
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50'
                            : 'bg-white/5 text-slate-400 border border-white/10 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {presetLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <span className="font-mono-num text-[11px] text-slate-500">1</span>
                <input
                  id="impact-horizon-slider"
                  type="range"
                  min={IMPACT_CONFIG.minYears}
                  max={IMPACT_CONFIG.maxYears}
                  step={1}
                  value={years}
                  onChange={(e) => {
                    setYears(Number(e.target.value));
                    setHoveredYear(null);
                  }}
                  aria-label={COPY.impact.controls.horizonLabel[lang]}
                  aria-valuetext={yearLabelText}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                />
                <span className="font-mono-num text-[11px] text-slate-500">25</span>
              </div>
            </div>
          </div>
        </div>

        {/* TWO BALANCED VISUAL PILLARS */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
          {/* LEFT PILLAR — FINANCIAL IMPACT */}
          <article
            data-testid="impact-financial-card"
            className="glass-panel flex flex-col justify-between rounded-2xl p-6 sm:p-8"
          >
            <div>
              {/* Pillar Header */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg sm:text-xl font-semibold text-white">
                  {COPY.impact.financial.title[lang]}
                </h3>
                <span className="text-xs text-slate-400">
                  {activeScenario.description[lang]}
                </span>
              </div>

              {/* Hero Readout + Annual Average */}
              <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {COPY.impact.financial.cumulativeLabel[lang]} · {yearLabelText}
                  </p>
                  <p
                    data-testid="impact-total-savings"
                    dir="ltr"
                    className="mt-2 inline-block font-mono-num text-4xl sm:text-5xl font-bold tracking-tight text-amber-400"
                  >
                    {formatCurrencyCompact(animatedSavingsUsd, currency, lang)}
                  </p>
                </div>

                <div className="text-start sm:text-end">
                  <p className="text-xs text-slate-400">
                    {COPY.impact.financial.annualAvgLabel[lang]}
                  </p>
                  <p
                    data-testid="impact-annual-savings"
                    className="mt-1 inline-flex items-baseline gap-1.5 text-lg sm:text-xl font-semibold text-cyan-300"
                  >
                    <span dir="ltr" className="font-mono-num">
                      {formatCurrencyCompact(animatedAnnualSavingsUsd, currency, lang)}
                    </span>
                    <span className="text-xs font-normal text-slate-400">
                      {COPY.impact.financial.perYear[lang]}
                    </span>
                  </p>
                </div>
              </div>

              {/* Interactive SVG Cumulative Savings Curve */}
              <div className="mt-6">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-200">
                    {COPY.impact.financial.chartTitle[lang]}
                  </span>
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block h-0.5 w-3.5 rounded bg-amber-400"
                      />
                      {COPY.impact.financial.legendSolar[lang]}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block h-0.5 w-3.5 border-t border-dashed border-cyan-400/80"
                      />
                      {benchmarkLabel}
                    </span>
                  </div>
                </div>

                <div
                  className="relative mt-3 rounded-xl border border-white/10 bg-[#050912]/80 p-2 sm:p-3"
                  dir="ltr"
                  onMouseLeave={() => setHoveredYear(null)}
                >
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="h-auto w-full select-none overflow-visible"
                    role="img"
                    aria-label={
                      lang === 'ar'
                        ? 'منحنى التوفير المالي التراكمي مقارنة بتكلفة الوقود والشبكة على مدار 25 عاماً'
                        : 'Cumulative solar savings growth curve over 25 years compared against avoided fossil and grid spend'
                    }
                  >
                    <defs>
                      <linearGradient
                        id="savingsAreaGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.34" />
                        <stop offset="65%" stopColor="#06B6D4" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.02" />
                      </linearGradient>
                      <linearGradient
                        id="savingsStrokeGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="0%"
                      >
                        <stop offset="0%" stopColor="#F59E0B" />
                        <stop offset="100%" stopColor="#22D3EE" />
                      </linearGradient>
                    </defs>

                    {/* Horizontal Gridlines & Y-Axis Ticks */}
                    {yTicks.map((tick, idx) => (
                      <g key={idx}>
                        <line
                          x1={padLeft}
                          y1={tick.y}
                          x2={chartWidth - padRight}
                          y2={tick.y}
                          stroke="rgba(148,163,184,0.12)"
                          strokeWidth="1"
                        />
                        <text
                          x={padLeft - 8}
                          y={tick.y + 4}
                          textAnchor="end"
                          fill="#94A3B8"
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {idx === 0
                            ? currency === 'USD'
                              ? '$0'
                              : '0'
                            : formatCurrencyCompact(tick.usd, currency, 'en')}
                        </text>
                      </g>
                    ))}

                    {/* X-Axis Year Labels */}
                    {[1, 5, 10, 15, 20, 25].map((yr) => (
                      <text
                        key={yr}
                        x={xForYear(yr)}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        fill={yr === inspectedYear ? '#FBBF24' : '#94A3B8'}
                        fontSize="10"
                        fontWeight={yr === inspectedYear ? '700' : '500'}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        Y{yr}
                      </text>
                    ))}

                    {/* Benchmark Fossil / Grid Spend Reference Curve */}
                    <path
                      d={benchmarkLinePath}
                      fill="none"
                      stroke="rgba(34,211,238,0.55)"
                      strokeWidth="1.6"
                      strokeDasharray="4 4"
                    />

                    {/* Projected Continuation Tail beyond selected horizon */}
                    {projectedTailPath && (
                      <path
                        d={projectedTailPath}
                        fill="none"
                        stroke="rgba(245,158,11,0.32)"
                        strokeWidth="1.8"
                        strokeDasharray="3 4"
                      />
                    )}

                    {/* Active Horizon Filled Area + Primary Stroke */}
                    <path d={activeAreaPath} fill="url(#savingsAreaGrad)" />
                    <path
                      d={activeLinePath}
                      fill="none"
                      stroke="url(#savingsStrokeGrad)"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Active / Hovered Year Vertical Crosshair & Data Markers */}
                    <line
                      x1={inspectedX}
                      y1={padTop}
                      x2={inspectedX}
                      y2={padTop + plotH}
                      stroke="rgba(245,158,11,0.45)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <circle
                      cx={inspectedX}
                      cy={inspectedBenchmarkY}
                      r="3.5"
                      fill="#070B14"
                      stroke="#22D3EE"
                      strokeWidth="1.75"
                    />
                    <circle
                      cx={inspectedX}
                      cy={inspectedY}
                      r="5"
                      fill="#F59E0B"
                      stroke="#070B14"
                      strokeWidth="2"
                    />

                    {/* Interactive Year Column Hit-Zones (1..25) */}
                    {projection.yearlySeries.map((pt) => {
                      const colWidth = plotW / IMPACT_CONFIG.maxYears;
                      const cx = xForYear(pt.year);
                      return (
                        <rect
                          key={pt.year}
                          x={cx - colWidth / 2}
                          y={padTop}
                          width={colWidth}
                          height={plotH}
                          fill="transparent"
                          className="cursor-crosshair"
                          onMouseEnter={() => setHoveredYear(pt.year)}
                          onClick={() => setHoveredYear(pt.year)}
                          aria-label={`Year ${pt.year}: ${formatCurrencyCompact(
                            pt.cumulativeSavingsUsd,
                            currency,
                            lang
                          )}`}
                        />
                      );
                    })}
                  </svg>

                  {/* BiDi-safe HTML Floating Tooltip Overlay */}
                  <div
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    data-testid="impact-chart-tooltip"
                    className="pointer-events-none absolute z-10 min-w-[168px] rounded-lg border border-amber-400/35 bg-[#070B14]/95 px-3 py-2 shadow-xl backdrop-blur-md"
                    style={{
                      left: `${tooltipLeftPct.toFixed(1)}%`,
                      top: `${tooltipTopPct}%`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-3 text-[11px] font-semibold text-amber-300">
                      <span>
                        {lang === 'ar'
                          ? `السنة ${inspectedPoint.year}`
                          : `Year ${inspectedPoint.year}`}
                      </span>
                      <span dir="ltr" className="font-mono-num text-slate-300">
                        {(inspectedPoint.cumulativeEnergyKwh / 1_000_000).toFixed(1)} GWh
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 text-[11px]">
                      <span className="text-slate-400">
                        {lang === 'ar' ? 'التوفير' : 'Saved'}
                      </span>
                      <span dir="ltr" className="font-mono-num font-semibold text-white">
                        {formatCurrencyCompact(
                          inspectedPoint.cumulativeSavingsUsd,
                          currency,
                          lang
                        )}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-3 text-[11px]">
                      <span className="text-slate-400">
                        {lang === 'ar' ? 'المرجع' : 'Ref'}
                      </span>
                      <span dir="ltr" className="font-mono-num text-cyan-300/90">
                        {formatCurrencyCompact(
                          inspectedPoint.cumulativeBenchmarkSpendUsd,
                          currency,
                          lang
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="mt-2 text-[11px] text-slate-400">
                  {COPY.impact.financial.hoverHint[lang]}
                </p>
              </div>
            </div>

            {/* Bottom 2 Compact Breakdown Tiles */}
            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <Zap
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {COPY.impact.financial.cleanEnergyLabel[lang]}
                  </p>
                  <p
                    data-testid="impact-clean-energy"
                    dir="ltr"
                    className="mt-1 inline-block font-mono-num text-xl font-bold text-white"
                  >
                    {animatedEnergyGwh.toFixed(1)}{' '}
                    <span className="text-xs font-semibold text-amber-300">GWh</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? '5.13 جيجاواط/ساعة سنوياً · تراجع 0.35%'
                      : '5.13 GWh / yr base · −0.35% / yr'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Fuel
                  className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {COPY.impact.financial.dieselAvoidedLabel[lang]}
                  </p>
                  <p
                    data-testid="impact-diesel-avoided"
                    dir="ltr"
                    className="mt-1 inline-block font-mono-num text-xl font-bold text-white"
                  >
                    {formatVolumeCompact(
                      animatedDieselLiters,
                      COPY.impact.financial.litersUnit[lang]
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {scenarioId === 'grid'
                      ? COPY.impact.financial.gridOnlyNote[lang]
                      : lang === 'ar'
                      ? `${Math.round(
                          activeScenario.dieselOffsetShare * 100
                        )}% تعويض × 0.27 لتر/ك.و.س`
                      : `${Math.round(
                          activeScenario.dieselOffsetShare * 100
                        )}% × 0.27 L/kWh`}
                  </p>
                </div>
              </div>
            </div>
          </article>

          {/* RIGHT PILLAR — ENVIRONMENTAL IMPACT (CO2 REDUCTION) */}
          <article
            data-testid="impact-environmental-card"
            className="glass-panel flex flex-col justify-between rounded-2xl p-6 sm:p-8"
          >
            <div>
              {/* Pillar Header */}
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-display text-lg sm:text-xl font-semibold text-white">
                  {COPY.impact.environmental.title[lang]}
                </h3>
                <span dir="ltr" className="text-xs text-emerald-300/90 font-mono-num">
                  0.827 kg CO₂ / kWh
                </span>
              </div>

              {/* Emerald Hero CO2 Readout + Precision Radial Progress Ring */}
              <div className="mt-5 flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-400">
                    {COPY.impact.environmental.totalCo2Label[lang]} · {yearLabelText}
                  </p>
                  <div className="mt-2 flex flex-wrap items-baseline gap-2">
                    <span
                      data-testid="impact-total-co2"
                      dir="ltr"
                      className="font-mono-num text-4xl sm:text-5xl font-bold tracking-tight text-emerald-400"
                    >
                      {Math.round(animatedCo2Tonnes).toLocaleString('en-US')}
                    </span>
                    <span className="text-base font-semibold text-emerald-200">
                      {COPY.impact.environmental.tonnesUnit[lang]}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-300">
                    <span dir="ltr" className="font-mono-num">
                      {Math.round(projection.annualAvgCo2Tonnes).toLocaleString('en-US')}
                    </span>{' '}
                    <span className="text-slate-400">
                      {COPY.impact.environmental.tonnesPerYear[lang]}
                    </span>
                  </p>
                </div>

                {/* Radial Progress Ring */}
                <div className="flex items-center gap-3.5 sm:flex-col sm:gap-1.5 shrink-0">
                  <div className="relative h-28 w-28">
                    <svg
                      viewBox="0 0 112 112"
                      className="h-full w-full -rotate-90"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient
                          id="co2RingGrad"
                          x1="0%"
                          y1="0%"
                          x2="100%"
                          y2="100%"
                        >
                          <stop offset="0%" stopColor="#10B981" />
                          <stop offset="100%" stopColor="#06B6D4" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="56"
                        cy="56"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="8"
                      />
                      <circle
                        cx="56"
                        cy="56"
                        r={ringRadius}
                        fill="none"
                        stroke="url(#co2RingGrad)"
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        className="transition-[stroke-dashoffset] duration-300 ease-out"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span dir="ltr" className="font-mono-num text-xl font-bold text-white">
                        {lifecyclePercent}%
                      </span>
                      <span className="text-[10px] font-medium text-emerald-300">
                        CO₂
                      </span>
                    </div>
                  </div>
                  <p className="max-w-[130px] text-start sm:text-center text-[11px] leading-snug text-slate-400">
                    {COPY.impact.environmental.lifecycleShare[lang]}
                  </p>
                </div>
              </div>

              {/* 3 Real-World Equivalents with Live Horizontal Impact Bars */}
              <div className="mt-6">
                <p className="text-xs font-semibold text-slate-300">
                  {COPY.impact.environmental.equivalentsHeading[lang]}
                </p>

                <div className="mt-4 divide-y divide-white/10">
                  {/* Equivalent 1: Mature Trees */}
                  <div className="py-4 first:pt-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Trees
                          className="h-4 w-4 shrink-0 text-emerald-400"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-white">
                          {COPY.impact.environmental.treesTitle[lang]}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          data-testid="impact-trees-value"
                          dir="ltr"
                          className="font-mono-num text-lg font-bold text-emerald-400"
                        >
                          ~{Math.round(animatedTreesPerYear).toLocaleString('en-US')}
                        </span>
                        <span className="text-xs text-slate-400">
                          {COPY.impact.environmental.treesUnit[lang]}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-300 ease-out"
                        style={{ width: `${Math.max(4, lifecyclePercent)}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>{COPY.impact.environmental.treesBasis[lang]}</span>
                      <span className="text-emerald-300/90">
                        <span dir="ltr" className="font-mono-num">
                          {(projection.equivalentTreeYearsCumulative / 1_000_000).toFixed(2)}M
                        </span>{' '}
                        {lang === 'ar' ? 'شجرة·سنة إجمالاً' : 'tree-yrs cumulative'}
                      </span>
                    </div>
                  </div>

                  {/* Equivalent 2: Passenger Cars Removed */}
                  <div className="py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <CarFront
                          className="h-4 w-4 shrink-0 text-cyan-400"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-white">
                          {COPY.impact.environmental.carsTitle[lang]}
                        </span>
                      </div>
                      <div className="flex items-baseline gap-1.5">
                        <span
                          data-testid="impact-cars-value"
                          dir="ltr"
                          className="font-mono-num text-lg font-bold text-cyan-300"
                        >
                          ~{Math.round(animatedCarsPerYear).toLocaleString('en-US')}
                        </span>
                        <span className="text-xs text-slate-400">
                          {COPY.impact.environmental.carsUnit[lang]}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-[width] duration-300 ease-out"
                        style={{ width: `${Math.max(4, lifecyclePercent)}%` }}
                      />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                      <span>{COPY.impact.environmental.carsBasis[lang]}</span>
                      <span className="text-cyan-300/90">
                        <span dir="ltr" className="font-mono-num">
                          {Math.round(
                            projection.equivalentCarYearsCumulative
                          ).toLocaleString('en-US')}
                        </span>{' '}
                        {lang === 'ar' ? 'سيارة·سنة إجمالاً' : 'car-yrs cumulative'}
                      </span>
                    </div>
                  </div>

                  {/* Equivalent 3: Shaded Desert Cooling Benefit */}
                  <div className="pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <Sun
                          className="h-4 w-4 shrink-0 text-amber-400"
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-white">
                          {COPY.impact.environmental.coolingTitle[lang]}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-amber-300">
                        {COPY.impact.environmental.coolingMetric[lang]}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-slate-300">
                      {COPY.impact.environmental.coolingDesc[lang]}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Quiet Carbon Footprint Context Bar */}
            <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <Leaf
                  className="h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>
                  {lang === 'ar'
                    ? 'نظام هجين خالٍ من الانبعاثات المباشرة طوال دورة التشغيل'
                    : 'Zero direct operational emissions across the full 25-year canopy lifecycle'}
                </span>
              </div>
              <span className="font-mono-num font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                {lang === 'ar' ? '25 سنة' : '25 YR'}
              </span>
            </div>
          </article>
        </div>

        {/* METHODOLOGY FOOTNOTE */}
        <div className="mt-6 flex items-start gap-2.5 text-xs leading-relaxed text-slate-400">
          <Info
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500"
            aria-hidden="true"
          />
          <p>{COPY.impact.methodology[lang]}</p>
        </div>
      </div>
    </section>
  );
}
