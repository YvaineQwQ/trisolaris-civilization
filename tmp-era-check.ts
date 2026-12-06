import { createCivilizationState } from "./src/civilization";
import { createInitialBuildingState, aggregateBuildingEffects, totalMaintenance, totalWorkers, BUILDING_DEFS } from "./src/buildings";
import { createTechState, getTechMultipliers, aggregateTechEffects } from "./src/technology";
import { resolveTurn } from "./src/economy";
import type { EnvironmentState, TurnContext } from "./src/core/types";

function env(): EnvironmentState {
  return { stellarFlux: 1, equilibriumTempC: 16, surfaceTempC: 16, greenhouseK: 33, albedo: 0.3,
    habitability: 0.85, ecology: 0.8, water: 0.8, atmosphere: 1, weather: "clear", fluxAnomaly: 1,
    lastUpdateYear: 0, temperatureHistory: [{ year: 0, tempC: 16, flux: 1 }], lastHistorySample: 0 };
}
for (const difficulty of ["easy", "normal", "hard", "nightmare"] as const) {
  const civ = createCivilizationState({ difficulty, mode: "normal", seed: "S" });
  const b = createInitialBuildingState();
  const tech = createTechState();
  const e = env();
  const effects = aggregateBuildingEffects(b, BUILDING_DEFS, civ.era);
  const ctx: TurnContext = {
    years: 0.5, turn: 1, env: e, physics: { planetAlive: true } as never,
    buildingEffects: effects, techEffects: aggregateTechEffects(tech), techMultipliers: getTechMultipliers(tech),
    crisis: { foodMultiplier: 1, energyDemandMultiplier: 1, stabilityPenalty: 0, disasterDamage: 0 },
    mode: "normal", difficulty, year: 0.5,
    maintenance: totalMaintenance(b, BUILDING_DEFS), observatoryLevel: 0, researchedCount: 0,
    workerJobs: totalWorkers(b, BUILDING_DEFS), era: civ.era,
  };
  const report = resolveTurn(civ, ctx);
  const f = civ.flows;
  console.log(difficulty, {
    pop: civ.population.toFixed(1), food: civ.resources.food.amount.toFixed(1), foodNet: f.food.net.toFixed(1),
    water: civ.resources.water.amount.toFixed(1), waterNet: f.water.net.toFixed(1),
    minerals: f.minerals.net.toFixed(1), science: f.science.net.toFixed(2),
    stability: civ.stability.toFixed(1), growth: civ.growthPerYear.toFixed(4),
    starve: civ.starvation.toFixed(1), collapsed: report.collapsed,
    energy: civ.resources.energy.amount, metals: civ.resources.metals.amount,
    industry: civ.industryCapacity,
  });
}
// 60 years idle (120 turns) easy/normal/hard quick balance probe
function simulate(difficulty: "easy"|"normal"|"hard"|"nightmare", turns: number, stress = false) {
  const civ = createCivilizationState({ difficulty, mode: "normal", seed: "S" });
  const b = createInitialBuildingState();
  const tech = createTechState();
  const base = env();
  for (let i = 0; i < turns; i++) {
    const t = stress ? 16 + Math.sin(i / 8) * 35 : 16;
    const e = { ...base, surfaceTempC: t, equilibriumTempC: t };
    const effects = aggregateBuildingEffects(b, BUILDING_DEFS, civ.era);
    const ctx: TurnContext = {
      years: 0.5, turn: i + 1, env: e, physics: { planetAlive: true } as never,
      buildingEffects: effects, techEffects: aggregateTechEffects(tech), techMultipliers: getTechMultipliers(tech),
      crisis: { foodMultiplier: 1, energyDemandMultiplier: 1, stabilityPenalty: 0, disasterDamage: 0 },
      mode: "normal", difficulty, year: i * 0.5,
      maintenance: totalMaintenance(b, BUILDING_DEFS), observatoryLevel: 0, researchedCount: 0,
      workerJobs: totalWorkers(b, BUILDING_DEFS), era: civ.era,
    };
    const rep = resolveTurn(civ, ctx);
    if (rep.collapsed) return { turn: i + 1, collapsed: true, pop: civ.population.toFixed(0), reason: rep.collapseReason };
  }
  return { turn: turns, collapsed: false, pop: civ.population.toFixed(0), food: civ.resources.food.amount.toFixed(0), water: civ.resources.water.amount.toFixed(0), stability: civ.stability.toFixed(0) };
}
console.log("IDLE 60y:", JSON.stringify({ easy: simulate("easy", 120), normal: simulate("normal", 120), hard: simulate("hard", 120), nightmare: simulate("nightmare", 120) }, null, 1));
console.log("STRESS(±35C sin) 60y:", JSON.stringify({ easy: simulate("easy", 120, true), normal: simulate("normal", 120, true) }, null, 1));
