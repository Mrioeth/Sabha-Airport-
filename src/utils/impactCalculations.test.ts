import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateImpactProjection,
  clampHorizonYears,
  formatCurrencyCompact,
  formatVolumeCompact,
} from './impactCalculations';

test('clampHorizonYears enforces 1..25 year bounds safely', () => {
  assert.equal(clampHorizonYears(0), 1);
  assert.equal(clampHorizonYears(-5), 1);
  assert.equal(clampHorizonYears(30), 25);
  assert.equal(clampHorizonYears(10.4), 10);
  assert.equal(clampHorizonYears(Number.NaN), 25);
});

test('base annual kWh and 25-year compounding degradation match exact Hi-MO 9 specs', () => {
  const proj = calculateImpactProjection('hybrid', 25);

  // 2800 kW * 1833 kWh/kWp = 5,132,400 kWh/yr base
  assert.equal(proj.baseAnnualKwh, 5_132_400);
  assert.equal(proj.yearlySeries.length, 25);

  // Year 1 factor = 0.99, Year 25 factor = 0.99 - 24 * 0.0035 = 0.906
  assert.ok(Math.abs(proj.yearlySeries[0].degradationFactor - 0.99) < 1e-9);
  assert.ok(Math.abs(proj.yearlySeries[24].degradationFactor - 0.906) < 1e-9);

  // Sum over y=1..25 of (0.99 - (y-1)*0.0035) = 23.7 -> 121,637,880 kWh (121.64 GWh)
  assert.ok(Math.abs(proj.totalEnergyKwh - 121_637_880) < 1e-3);
  assert.equal(proj.totalEnergyGwh.toFixed(1), '121.6');
});

test('Hybrid scenario 25-year financial & diesel savings match expected figures', () => {
  const proj = calculateImpactProjection('hybrid', 25);

  // 121,637,880 * $0.16 = $19,462,060.80 -> $19.5M
  assert.ok(Math.abs(proj.totalSavingsUsd - 19_462_060.8) < 1e-2);
  assert.equal(formatCurrencyCompact(proj.totalSavingsUsd, 'USD', 'en'), '$19.5M');

  // $19,462,060.80 * 6.35 = 123,584,086.08 LYD -> 123.6M د.ل
  assert.ok(Math.abs(proj.totalSavingsUsd * 6.35 - proj.totalSavingsLyd) < 1e-2);
  assert.equal(formatCurrencyCompact(proj.totalSavingsUsd, 'LYD', 'ar'), '123.6M د.ل');

  // 30% diesel offset * 0.27 L/kWh = 9,852,668.28 L
  assert.ok(Math.abs(proj.totalDieselLiters - 9_852_668.28) < 1e-1);
});

test('Commercial Grid scenario has $0.11/kWh and zero diesel offset', () => {
  const proj = calculateImpactProjection('grid', 25);
  assert.ok(Math.abs(proj.totalSavingsUsd - 121_637_880 * 0.11) < 1e-2);
  assert.equal(proj.totalDieselLiters, 0);
  assert.equal(formatVolumeCompact(proj.totalDieselLiters, 'L'), '0 L');
});

test('Full Diesel scenario has $0.28/kWh and 100% diesel offset', () => {
  const proj = calculateImpactProjection('diesel', 25);
  assert.ok(Math.abs(proj.totalSavingsUsd - 121_637_880 * 0.28) < 1e-2);
  assert.ok(Math.abs(proj.totalDieselLiters - 121_637_880 * 0.27) < 1e-1);
});

test('CO2 reduction and tree/car equivalents compute accurately across horizons', () => {
  const proj25 = calculateImpactProjection('hybrid', 25);
  const proj1 = calculateImpactProjection('hybrid', 1);

  // 121,637,880 * 0.827 / 1000 = 100,594.52676 tonnes
  assert.ok(Math.abs(proj25.totalCo2Tonnes - 100_594.52676) < 1e-2);
  assert.equal(proj25.co2LifecycleRatio, 1);

  // Year 1: 5,081,076 * 0.827 / 1000 = 4,202.049852 tonnes
  assert.ok(Math.abs(proj1.totalCo2Tonnes - 4_202.049852) < 1e-2);
  assert.ok(proj1.co2LifecycleRatio > 0.04 && proj1.co2LifecycleRatio < 0.05);

  // Trees (22 kg/tree/yr) and cars (4.6 t/car/yr)
  assert.equal(
    Math.round(proj1.equivalentMatureTreesPerYear),
    Math.round((proj1.totalCo2Tonnes * 1000) / 22)
  );
  assert.equal(
    Math.round(proj1.equivalentCarsRemovedPerYear),
    Math.round(proj1.totalCo2Tonnes / 4.6)
  );
  assert.ok(proj25.equivalentTreeYearsCumulative > proj1.equivalentTreeYearsCumulative * 20);
  assert.ok(proj25.equivalentCarYearsCumulative > proj1.equivalentCarYearsCumulative * 20);
});
