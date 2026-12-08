import {
  CostScenarioId,
  CurrencyCode,
  IMPACT_CONFIG,
  Language,
} from '../config/projectConfig';

export interface YearlyImpactPoint {
  year: number;
  degradationFactor: number;
  annualEnergyKwh: number;
  cumulativeEnergyKwh: number;
  annualSavingsUsd: number;
  cumulativeSavingsUsd: number;
  /** Benchmark avoided fossil/grid spend curve for chart comparison */
  cumulativeBenchmarkSpendUsd: number;
  annualCo2Tonnes: number;
  cumulativeCo2Tonnes: number;
  annualDieselLiters: number;
  cumulativeDieselLiters: number;
}

export interface ImpactProjection {
  scenarioId: CostScenarioId;
  years: number;
  baseAnnualKwh: number;
  totalEnergyKwh: number;
  totalEnergyGwh: number;
  totalSavingsUsd: number;
  totalSavingsLyd: number;
  annualAvgSavingsUsd: number;
  annualAvgSavingsLyd: number;
  totalCo2Tonnes: number;
  annualAvgCo2Tonnes: number;
  /** Full 25-year CO2 target used to compute radial/bar progress ratios */
  lifecycle25YrCo2Tonnes: number;
  co2LifecycleRatio: number;
  totalDieselLiters: number;
  annualAvgDieselLiters: number;
  equivalentMatureTreesPerYear: number;
  equivalentTreeYearsCumulative: number;
  equivalentCarsRemovedPerYear: number;
  equivalentCarYearsCumulative: number;
  /** Full 1..25 series for smooth chart rendering and interactive hover */
  yearlySeries: YearlyImpactPoint[];
}

export function clampHorizonYears(years: number): number {
  if (!Number.isFinite(years)) return IMPACT_CONFIG.defaultYears;
  return Math.min(
    IMPACT_CONFIG.maxYears,
    Math.max(IMPACT_CONFIG.minYears, Math.round(years))
  );
}

/**
 * Computes exact year-by-year compounding degradation and cumulative
 * financial + carbon impact for Sebha International Airport's 2.8 MW system.
 *
 * Formula per year y (1..25):
 *   factor(y) = 0.99 - (y - 1) * 0.0035
 *   annualKwh(y) = installedCapacityKw * sebhaSpecificYieldKwhPerKwp * factor(y)
 */
export function calculateImpactProjection(
  scenarioId: CostScenarioId,
  rawYears: number
): ImpactProjection {
  const years = clampHorizonYears(rawYears);
  const scenario = IMPACT_CONFIG.costScenarios[scenarioId];
  const baseAnnualKwh =
    IMPACT_CONFIG.installedCapacityKw * IMPACT_CONFIG.sebhaSpecificYieldKwhPerKwp;

  // Comparison benchmark curve: compare Grid/Hybrid against full diesel backup cost,
  // and when full diesel is selected, compare against commercial grid spend so the
  // two curves remain distinct and informative across every scenario.
  const benchmarkRateUsdPerKwh =
    scenarioId === 'diesel'
      ? IMPACT_CONFIG.costScenarios.grid.rateUsdPerKwh
      : IMPACT_CONFIG.costScenarios.diesel.rateUsdPerKwh;

  const yearlySeries: YearlyImpactPoint[] = [];
  let runningEnergyKwh = 0;
  let runningSavingsUsd = 0;
  let runningBenchmarkUsd = 0;
  let runningCo2Tonnes = 0;
  let runningDieselLiters = 0;

  for (let y = 1; y <= IMPACT_CONFIG.maxYears; y++) {
    const degradationFactor =
      IMPACT_CONFIG.yearOnePerformanceFactor -
      (y - 1) * IMPACT_CONFIG.annualDegradationRate;
    const annualEnergyKwh = baseAnnualKwh * degradationFactor;
    const annualSavingsUsd = annualEnergyKwh * scenario.rateUsdPerKwh;
    const annualBenchmarkUsd = annualEnergyKwh * benchmarkRateUsdPerKwh;
    const annualCo2Tonnes = (annualEnergyKwh * IMPACT_CONFIG.co2FactorKgPerKwh) / 1000;
    const annualDieselLiters =
      annualEnergyKwh * scenario.dieselOffsetShare * IMPACT_CONFIG.dieselLitersPerKwh;

    runningEnergyKwh += annualEnergyKwh;
    runningSavingsUsd += annualSavingsUsd;
    runningBenchmarkUsd += annualBenchmarkUsd;
    runningCo2Tonnes += annualCo2Tonnes;
    runningDieselLiters += annualDieselLiters;

    yearlySeries.push({
      year: y,
      degradationFactor,
      annualEnergyKwh,
      cumulativeEnergyKwh: runningEnergyKwh,
      annualSavingsUsd,
      cumulativeSavingsUsd: runningSavingsUsd,
      cumulativeBenchmarkSpendUsd: runningBenchmarkUsd,
      annualCo2Tonnes,
      cumulativeCo2Tonnes: runningCo2Tonnes,
      annualDieselLiters,
      cumulativeDieselLiters: runningDieselLiters,
    });
  }

  const selectedPoint = yearlySeries[years - 1];
  const lifecycle25Point = yearlySeries[IMPACT_CONFIG.maxYears - 1];

  const totalEnergyKwh = selectedPoint.cumulativeEnergyKwh;
  const totalSavingsUsd = selectedPoint.cumulativeSavingsUsd;
  const totalSavingsLyd = totalSavingsUsd * IMPACT_CONFIG.usdToLydRate;
  const annualAvgSavingsUsd = totalSavingsUsd / years;
  const annualAvgSavingsLyd = totalSavingsLyd / years;

  const totalCo2Tonnes = selectedPoint.cumulativeCo2Tonnes;
  const annualAvgCo2Tonnes = totalCo2Tonnes / years;
  const totalDieselLiters = selectedPoint.cumulativeDieselLiters;
  const annualAvgDieselLiters = totalDieselLiters / years;

  const equivalentMatureTreesPerYear =
    (annualAvgCo2Tonnes * 1000) / IMPACT_CONFIG.co2KgPerMatureTreePerYear;
  const equivalentTreeYearsCumulative =
    (totalCo2Tonnes * 1000) / IMPACT_CONFIG.co2KgPerMatureTreePerYear;
  const equivalentCarsRemovedPerYear =
    annualAvgCo2Tonnes / IMPACT_CONFIG.co2TonnesPerCarPerYear;
  const equivalentCarYearsCumulative =
    totalCo2Tonnes / IMPACT_CONFIG.co2TonnesPerCarPerYear;

  return {
    scenarioId,
    years,
    baseAnnualKwh,
    totalEnergyKwh,
    totalEnergyGwh: totalEnergyKwh / 1_000_000,
    totalSavingsUsd,
    totalSavingsLyd,
    annualAvgSavingsUsd,
    annualAvgSavingsLyd,
    totalCo2Tonnes,
    annualAvgCo2Tonnes,
    lifecycle25YrCo2Tonnes: lifecycle25Point.cumulativeCo2Tonnes,
    co2LifecycleRatio:
      lifecycle25Point.cumulativeCo2Tonnes > 0
        ? totalCo2Tonnes / lifecycle25Point.cumulativeCo2Tonnes
        : 0,
    totalDieselLiters,
    annualAvgDieselLiters,
    equivalentMatureTreesPerYear,
    equivalentTreeYearsCumulative,
    equivalentCarsRemovedPerYear,
    equivalentCarYearsCumulative,
    yearlySeries,
  };
}

/**
 * Formats currency concisely with tabular-friendly numerals for both USD ($) and LYD (د.ل).
 */
export function formatCurrencyCompact(
  usdAmount: number,
  currency: CurrencyCode,
  lang: Language
): string {
  const amount = currency === 'LYD' ? usdAmount * IMPACT_CONFIG.usdToLydRate : usdAmount;
  const abs = Math.abs(amount);

  let compactNumber: string;
  if (abs >= 1_000_000) {
    compactNumber = `${(amount / 1_000_000).toFixed(1)}M`;
  } else if (abs >= 1_000) {
    compactNumber = `${Math.round(amount / 1_000).toLocaleString('en-US')}K`;
  } else {
    compactNumber = Math.round(amount).toLocaleString('en-US');
  }

  if (currency === 'USD') {
    return `$${compactNumber}`;
  }
  return lang === 'ar' ? `${compactNumber} د.ل` : `${compactNumber} LYD`;
}

/**
 * Formats large volumes (e.g. diesel liters) into clean compact notation.
 */
export function formatVolumeCompact(value: number, unit: string): string {
  if (value <= 0) return `0 ${unit}`;
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M ${unit}`;
  }
  if (value >= 1_000) {
    return `${Math.round(value / 1_000).toLocaleString('en-US')}K ${unit}`;
  }
  return `${Math.round(value).toLocaleString('en-US')} ${unit}`;
}
