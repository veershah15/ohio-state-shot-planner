import test from 'node:test'
import assert from 'node:assert/strict'
import { initialRoster, openerAllocation, optimizeShots, planFitsCaps, type PlayerPlanInput } from '../src/optimizer.ts'
import { easternDate, nextOpponentName } from '../src/schedule.ts'
import { planCsv } from '../src/exportPlan.ts'

test('CSV export preserves the full scenario and labels modeled points', () => {
  const result = optimizeShots(initialRoster, 60, 28, 0.8)
  const csv = planCsv('Example opponent', initialRoster, result, 60, 28, 0.8)
  const lines = csv.trimEnd().split('\r\n')
  assert.equal(lines.length, initialRoster.length + 2)
  assert.ok(lines[0].includes('"2026–27 source URL"'))
  assert.ok(lines[0].includes('"2025–26 source URL (if pooled)"'))
  assert.ok(lines[1].includes('"Official Ohio State totals through Dec 30, checked Jan 2, 2027"'))
  assert.ok(lines[1].includes('"Example opponent"'))
  assert.ok(lines[1].includes('"0.8"'))
  assert.ok(lines[1].includes('"John Mobley Jr."'))
  assert.ok(lines.at(-1)?.includes('"TEAM TOTAL"'))
  assert.ok(lines.at(-1)?.includes('"32","28"'))
  assert.ok(lines.at(-1)?.includes('"Scenario expected field-goal points, not win probability"'))
  assert.ok(lines[1].includes('"https://ohiostatebuckeyes.com/sports/mens-basketball/stats/2025-26"'))
  assert.ok(lines[2].includes('"https://ohiostatebuckeyes.com/sports/mens-basketball/stats/2025-26"'))
  assert.ok(lines[3].includes('"2026–27 through fifteen team games, shrunk toward prior","","Yes"'))
  assert.ok(lines.every(line => (line.match(/","/g) ?? []).length === 19))
})

test('dated shooting defaults use the fifteen-game official totals while retaining BYU shot mix', () => {
  const mobley = initialRoster.find(p => p.id === 'mobley')!
  const bynum = initialRoster.find(p => p.id === 'bynum')!
  const pippen = initialRoster.find(p => p.id === 'pippen')!
  const smith = initialRoster.find(p => p.id === 'alex-smith')!
  assert.deepEqual([mobley.twoRate, mobley.threeRate], [52.9, 42.4])
  assert.deepEqual([bynum.twoRate, bynum.threeRate], [64.9, 29.8])
  assert.deepEqual([pippen.twoRate, pippen.threeRate], [47.1, 37.7])
  assert.deepEqual([smith.twoRate, smith.threeRate, smith.available], [50, 32.4, false])
  assert.match(smith.source, /One 2026–27 three-point attempt/)
  assert.equal(openerAllocation.reduce((sum, p) => sum + p.two + p.three, 0), 60)
  assert.equal(openerAllocation.reduce((sum, p) => sum + p.three, 0), 28)
})

test('full-game plan assigns exactly the requested two and three attempts within every cap', () => {
  const result = optimizeShots(initialRoster, 60, 28, 0.8)
  assert.equal(result.feasible, true)
  assert.equal(result.allocations.reduce((sum, player) => sum + player.two, 0), 32)
  assert.equal(result.allocations.reduce((sum, player) => sum + player.three, 0), 28)
  for (const allocation of result.allocations) {
    const player = initialRoster.find(item => item.id === allocation.id)!
    assert.ok(allocation.two <= player.maxTwo)
    assert.ok(allocation.three <= player.maxThree)
    assert.ok(allocation.two + allocation.three <= player.maxTotal)
    if (!player.available) assert.equal(allocation.two + allocation.three, 0)
  }
})

test('the better scorer receives the shot when one attempt is available', () => {
  const small: PlayerPlanInput[] = [
    { ...initialRoster[0], id: 'low', twoRate: 35, threeRate: 25, maxTwo: 1, maxThree: 1, maxTotal: 1 },
    { ...initialRoster[1], id: 'high', twoRate: 70, threeRate: 60, maxTwo: 1, maxThree: 1, maxTotal: 1 },
  ]
  assert.equal(optimizeShots(small, 1, 1, 0).allocations.find(p => p.id === 'high')?.three, 1)
  assert.equal(optimizeShots(small, 1, 0, 0).allocations.find(p => p.id === 'high')?.two, 1)
})

test('infeasible caps are reported rather than inventing extra attempts', () => {
  const players = initialRoster.map(p => ({ ...p, maxTotal: 0 }))
  const result = optimizeShots(players, 60, 28, 0.8)
  assert.equal(result.feasible, false)
  assert.equal(result.allocated, 0)
})

test('invalid numeric model inputs cannot produce a plausible-looking plan', () => {
  const badDecay = optimizeShots(initialRoster, 60, 28, Number.NaN)
  assert.equal(badDecay.feasible, false)
  assert.equal(badDecay.expected, 0)
  const badRate = initialRoster.map(p => p.id === 'mobley' ? { ...p, threeRate: Number.NaN } : p)
  assert.equal(optimizeShots(badRate, 60, 28, 0.8).feasible, false)
  const fractionalCap = initialRoster.map(p => p.id === 'mobley' ? { ...p, maxTotal: 4.5 } : p)
  assert.equal(optimizeShots(fractionalCap, 60, 28, 0.8).feasible, false)
})

test('opener comparison is unavailable when current availability or caps exclude its shots', () => {
  assert.equal(planFitsCaps(initialRoster, openerAllocation), true)
  const unavailable = initialRoster.map(p => p.id === 'mobley' ? { ...p, available: false } : p)
  assert.equal(planFitsCaps(unavailable, openerAllocation), false)
  const capped = initialRoster.map(p => p.id === 'mobley' ? { ...p, maxThree: 4 } : p)
  assert.equal(planFitsCaps(capped, openerAllocation), false)
})

test('default opponent advances to the next scheduled game in Eastern time', () => {
  assert.equal(nextOpponentName('2026-11-21'), 'Vanderbilt')
  assert.equal(nextOpponentName('2026-11-25'), 'Lipscomb')
  assert.equal(nextOpponentName('2026-12-31'), 'Iowa')
  assert.equal(nextOpponentName('2027-01-07'), 'Illinois')
  assert.equal(nextOpponentName('2027-01-18'), 'Michigan State')
  assert.equal(nextOpponentName('2027-01-24'), 'BYU')
  assert.equal(easternDate(new Date('2026-11-25T02:00:00Z')), '2026-11-24')
})
