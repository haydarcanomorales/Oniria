const assert = require("node:assert/strict");
const {
  buildNumerologyFallback,
  sanitizeNumerologyChart,
} = require("../numerology");

const chart = sanitizeNumerologyChart({
  calculationVersion: "pythagorean_es_v2",
  birthDate: "1990-06-15",
  birthName: "Este dato debe eliminarse",
  readingFocus: "relationships",
  core: {
    activeName: null,
    birthday: 6,
    expression: 22,
    lifePath: 4,
    maturity: 8,
    personality: 4,
    soulUrge: 9,
  },
  compounds: {
    activeName: null,
    birthday: {display: "15/6", reduced: 6, total: 15},
    expression: {display: "22", reduced: 22, total: 22},
    lifePath: {display: "13/4", reduced: 4, total: 13},
    maturity: {display: "26/8", reduced: 8, total: 26},
    personality: {display: "13/4", reduced: 4, total: 13},
    soulUrge: {display: "18/9", reduced: 9, total: 18},
  },
  cycle: {
    calendarYear: new Date().getUTCFullYear(),
    personalYear: 4,
    personalYearCompound: {display: "13/4", reduced: 4, total: 13},
  },
  completeness: "birth_name",
});

assert.equal(chart.core.lifePath, 4);
assert.equal(chart.core.expression, 22);
assert.equal(chart.core.activeName, null);
assert.equal(chart.convention.enye, "n");
assert.equal(chart.readingFocus, "relationships");
assert.equal(chart.compounds.lifePath.display, "13/4");
assert.equal("birthName" in chart, false);
assert.equal("birthDate" in chart, false);

const reading = buildNumerologyFallback(chart);
assert.equal(reading.strengths.length, 3);
assert.equal(reading.growthEdges.length, 3);
assert.equal(reading.reflectionQuestions.length, 3);
assert.equal(typeof reading.personalCycle, "string");
assert.equal(typeof reading.birthday, "string");
assert.equal(typeof reading.maturity, "string");
assert.equal(typeof reading.activeName, "string");

assert.throws(() => sanitizeNumerologyChart({
  calculationVersion: "unknown",
  core: {},
  cycle: {},
}));
assert.throws(() => sanitizeNumerologyChart({
  calculationVersion: "pythagorean_es_v2",
  core: {...chart.core, lifePath: 10},
  compounds: chart.compounds,
  cycle: chart.cycle,
}));
assert.throws(() => sanitizeNumerologyChart({
  ...chart,
  cycle: {
    ...chart.cycle,
    personalYear: 11,
    personalYearCompound: {display: "11", reduced: 11, total: 11},
  },
}));
assert.throws(() => sanitizeNumerologyChart({
  ...chart,
  compounds: {
    ...chart.compounds,
    lifePath: {display: "14/4", reduced: 4, total: 14},
  },
}));

console.log("Numerology backend checks passed.");

