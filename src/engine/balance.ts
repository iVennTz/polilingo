// Los números del circuito. Los comprueba economy.test.ts junto con los precios de content/catalog.json.
export const BALANCE = {
  lessonPoints: 10,
  lessonMoves: 10,
  perfectBonusMoves: 2,
  reviewPoints: 5,
  reviewMoves: 5,
  spinsPerGoal: 1,
  skipStageMoves: 50,
  swapCost: 1,
  levelMoves: 20,
  hiddenCost: 2,
  quizBonus: 2,
  levelRewardBase: 10,
  hiddenReward: 2,
  wheelWeights: { materials: 50, moves: 30, joker: 15, decor: 5 },
  wheelMaterials: 4,
  wheelMoves: 5,
} as const;
