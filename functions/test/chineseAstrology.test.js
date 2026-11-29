const assert = require("node:assert/strict");
const {
  buildDailyFallback,
  buildNatalFallback,
  calculateDailyContext,
  calculateNatalProfile,
} = require("../chineseAstrology");

const horseChart = calculateNatalProfile({
  birthDate: "1990-06-15",
  birthTime: "10:00",
  yearBoundary: "lunar_new_year",
});

assert.equal(horseChart.primary.animalId, "horse");
assert.equal(horseChart.primary.elementId, "metal");
assert.equal(horseChart.primary.polarity, "yang");
assert.equal(horseChart.pillars.year.value, "庚午");
assert.equal(horseChart.pillars.time.value, "癸巳");
assert.equal(horseChart.completeness, "four_pillars");
assert.equal(horseChart.limitations.length, 2);
assert.equal(
    horseChart.elementBalance.reduce((sum, item) => sum + item.count, 0),
    8,
);

const lunarBoundaryChart = calculateNatalProfile({
  birthDate: "2025-01-30",
  birthTime: "",
  yearBoundary: "lunar_new_year",
});
const liChunBoundaryChart = calculateNatalProfile({
  birthDate: "2025-01-30",
  birthTime: "",
  yearBoundary: "li_chun",
});

assert.equal(lunarBoundaryChart.primary.animalId, "snake");
assert.equal(liChunBoundaryChart.primary.animalId, "dragon");
assert.equal(lunarBoundaryChart.alternatives.boundaryChangesResult, true);
assert.equal(lunarBoundaryChart.pillars.time, null);
assert.equal(lunarBoundaryChart.completeness, "three_pillars");
assert.equal(lunarBoundaryChart.limitations.length, 3);

const dailyRat = calculateDailyContext("2026-11-28", "rat");
assert.equal(dailyRat.day.pillar, "丙午");
assert.equal(dailyRat.day.animalId, "horse");
assert.equal(dailyRat.relation.id, "clash");
assert.equal(dailyRat.symbolism.number >= 1, true);
assert.equal(dailyRat.symbolism.number <= 9, true);
assert.equal(dailyRat.symbolism.method, "editorial_reflection");

const natalFallback = buildNatalFallback(horseChart);
assert.equal(natalFallback.strengths.length, 3);
assert.equal(natalFallback.growthEdges.length, 3);
assert.equal(natalFallback.reflectionQuestions.length, 3);

const dailyFallback = buildDailyFallback(dailyRat);
[
  "headline",
  "overview",
  "energy",
  "relationships",
  "workCreativity",
  "wellbeing",
  "microAction",
  "reflectionQuestion",
].forEach((key) => assert.equal(typeof dailyFallback[key], "string"));

assert.throws(() => calculateNatalProfile({
  birthDate: "2025-02-30",
  birthTime: "",
  yearBoundary: "lunar_new_year",
}));

console.log("Chinese astrology checks passed.");
