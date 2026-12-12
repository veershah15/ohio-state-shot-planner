import type { OptimizeResult, PlayerPlanInput } from './optimizer.js'

const quote = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`

export function planCsv(opponent: string, players: PlayerPlanInput[], result: OptimizeResult, total: number, threes: number, decay: number): string {
  if (!result.feasible) throw new Error('Only feasible shot plans can be exported.')
  const header = ['Opponent', 'Shooting snapshot', 'Shooting source URL', 'Team FGA', 'Team 3PA', 'Quality drop per extra shot (pp)', 'Player', 'Default input provenance (rates editable)', 'Available', 'Input 2PT %', 'Input 3PT %', 'Matchup adjustment (pp)', 'Max twos', 'Max threes', 'Max total', 'Planned twos', 'Planned threes', 'Expected FG points', 'Interpretation']
  const shared = [opponent, 'Official Ohio State totals through Dec 2, checked Dec 5, 2026', 'https://ohiostatebuckeyes.com/sports/mens-basketball/stats/2026-27', total, threes, decay]
  const rows = players.map(player => {
    const allocation = result.allocations.find(item => item.id === player.id)!
    return [...shared, player.name, player.source, player.available ? 'Yes' : 'No', player.twoRate, player.threeRate, player.matchup, player.maxTwo, player.maxThree, player.maxTotal, allocation.two, allocation.three, allocation.expected.toFixed(2), 'Scenario expected field-goal points, not win probability']
  })
  rows.push([...shared, 'TEAM TOTAL', ...Array(8).fill(''), total - threes, threes, result.expected.toFixed(2), 'Scenario expected field-goal points, not win probability'])
  return [header, ...rows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n'
}
