import { useMemo, useState } from 'react'
import { initialRoster, openerAllocation, optimizeShots, planFitsCaps, scorePlan, type PlayerPlanInput } from './optimizer'
import { planCsv } from './exportPlan'

type Opponent = { name: string; date: string; note: string }
export default function GamePlan({ opponent, opponents, onOpponentChange }: {
  opponent: string
  opponents: Opponent[]
  onOpponentChange: (name: string) => void
}) {
  const [roster, setRoster] = useState<PlayerPlanInput[]>(initialRoster)
  const [total, setTotal] = useState(60)
  const [threes, setThrees] = useState(28)
  const [decay, setDecay] = useState(0.8)
  const [showInputs, setShowInputs] = useState(false)
  const result = useMemo(() => optimizeShots(roster, total, threes, decay), [roster, total, threes, decay])
  const baseline = useMemo(() => scorePlan(roster, openerAllocation, decay), [roster, decay])
  const delta = result.expected - baseline
  const comparableToOpener = total === 60 && threes === 28 && planFitsCaps(roster, openerAllocation)
  const ranked = [...result.allocations].sort((a, b) => (b.two + b.three) - (a.two + a.three))
  const lead = ranked[0]
  function change(id: string, field: keyof PlayerPlanInput, value: number | boolean) {
    setRoster(previous => previous.map(player => player.id === id ? { ...player, [field]: value } : player))
  }
  function choose(name: string) {
    onOpponentChange(name)
    setRoster(previous => previous.map(player => ({ ...player, matchup: 0 })))
  }
  function bounded(raw: string, min: number, max: number, integer = false): number | null {
    if (raw.trim() === '') return null
    const value = Number(raw)
    if (!Number.isFinite(value) || (integer && !Number.isInteger(value))) return null
    return Math.min(max, Math.max(min, value))
  }
  function downloadPlan() {
    if (!result.feasible) return
    const blob = new Blob(['\uFEFF', planCsv(opponent, roster, result, total, threes, decay)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ohio-state-shot-plan-${opponent.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
  const editNumber = (player: PlayerPlanInput, field: 'twoRate' | 'threeRate' | 'maxTotal' | 'maxTwo' | 'maxThree' | 'matchup', min: number, max: number) =>
    <input className="game-number" type="number" min={min} max={max} step={field === 'matchup' ? 1 : field.endsWith('Rate') ? 0.1 : 1}
      value={player[field]} aria-label={`${player.name} ${field}`}
      onChange={event => { const next = bounded(event.target.value, min, max, !field.endsWith('Rate')); if (next !== null) change(player.id, field, next) }} />
  return <section className="game-plan" aria-labelledby="game-plan-heading">
    <div className="game-plan-heading"><div><div className="eyebrow">FULL-GAME ALLOCATION <span>/ NEW MODEL</span></div><h2 id="game-plan-heading">An exact shot plan for the Buckeyes</h2><p>Set the shots available. The optimizer assigns every attempt to a player and shot type, subject to your availability, volume, and matchup assumptions.</p></div><span className="game-plan-badge">15 PLAYER ROSTER</span></div>
    <div className="game-controls">
      <label>OPPONENT<select value={opponent} onChange={event => choose(event.target.value)}>{opponents.map(item => <option key={item.name} value={item.name}>{item.name} · {item.date}</option>)}</select></label>
      <label>TOTAL FIELD-GOAL ATTEMPTS<input type="number" min="1" max="100" step="1" value={total} onChange={event => { const next = bounded(event.target.value, 1, 100, true); if (next === null) return; setTotal(next); setThrees(current => Math.min(current, next)) }} /></label>
      <label>THREE-POINT ATTEMPTS<input type="number" min="0" max={total} step="1" value={threes} onChange={event => { const next = bounded(event.target.value, 0, total, true); if (next !== null) setThrees(next) }} /></label>
      <label>QUALITY DROP PER EXTRA SHOT<input type="number" min="0" max="3" step="0.1" value={decay} onChange={event => { const next = bounded(event.target.value, 0, 3); if (next !== null) setDecay(next) }} /><small>Percentage points; model assumption</small></label>
    </div>
    <p className="game-explainer">The 60 attempts and 28 threes start from the <a href="https://ohiostatebuckeyes.com/sports/mens-basketball/stats/2026-27" target="_blank" rel="noreferrer">official BYU opener table ↗</a>. Shooting rates use official totals through Oregon on December 30, checked January 2, 2027; Mobley and Bynum also use <a href="https://ohiostatebuckeyes.com/sports/mens-basketball/stats/2025-26" target="_blank" rel="noreferrer">2025–26 totals ↗</a>. Shot totals are editable assumptions. Opponent names do not apply hidden defensive ratings; set player matchup adjustments below.</p>
    {result.feasible ? <>
      <div className="game-summary"><div><small>OPTIMIZED FIELD-GOAL POINTS</small><strong>{result.expected.toFixed(1)}</strong><span>Scenario expected value, excluding free throws</span></div><div><small>VS OPENER SHOT MIX</small><strong className={comparableToOpener && delta >= 0 ? 'positive' : ''}>{comparableToOpener ? `${delta >= 0 ? '+' : ''}${delta.toFixed(1)}` : '—'}</strong><span>{comparableToOpener ? 'Same 60 shots / 28 threes, modeled with the January 2 rate snapshot' : 'Requires 60 shots / 28 threes and an opener-eligible roster'}</span></div><div><small>FIRST OPTION BY VOLUME</small><strong className="leader-name">{roster.find(p => p.id === lead?.id)?.name ?? '—'}</strong><span>{lead ? lead.two + lead.three : 0} planned attempts</span></div></div>
      <div className="game-table-wrap"><table className="game-table"><thead><tr><th>BUCKEYE</th><th>TWOS</th><th>THREES</th><th>TOTAL SHOTS</th><th>EXPECTED FG PTS</th><th>INPUT QUALITY</th></tr></thead><tbody>{ranked.map(item => { const player = roster.find(p => p.id === item.id)!; return <tr key={item.id} className={item.two + item.three ? '' : 'zero-row'}><td><b>#{player.number} {player.name}</b></td><td>{item.two}</td><td>{item.three}</td><td><strong>{item.two + item.three}</strong></td><td>{item.expected.toFixed(1)}</td><td>{player.source}</td></tr> })}</tbody><tfoot><tr><td>TEAM TOTAL</td><td>{total - threes}</td><td>{threes}</td><td>{total}</td><td>{result.expected.toFixed(1)}</td><td>Exact integer allocation</td></tr></tfoot></table></div>
      <div className="game-export"><span>Export the allocations with every input and the dated shooting snapshot.</span><button type="button" onClick={downloadPlan}>Download plan CSV</button></div>
    </> : <div className="game-error" role="alert">{result.reason} Open model inputs to adjust the roster.</div>}
    <div className="game-model"><button type="button" aria-expanded={showInputs} onClick={() => setShowInputs(!showInputs)}>{showInputs ? 'Hide' : 'Edit'} roster availability, rates, and shot limits <span>{showInputs ? '−' : '+'}</span></button>{showInputs && <><p>Players who appeared in the BYU opener start as available; others start off. This is a scenario choice, not an injury report. Mobley and Bynum pool 2025–26 with fifteen 2026–27 games. Other players' totals through fifteen team games shrink toward illustrative 50% two-point / 34% three-point priors. Players without field-goal attempts use those priors alone; Alex Smith has one three-point attempt, so his estimate remains prior-led.</p><div className="game-table-wrap"><table className="game-table input-table"><thead><tr><th>AVAILABLE</th><th>PLAYER</th><th>2PT %</th><th>3PT %</th><th>MATCHUP ±pp</th><th>MAX 2S</th><th>MAX 3S</th><th>MAX TOTAL</th></tr></thead><tbody>{roster.map(player => <tr key={player.id}><td><input type="checkbox" checked={player.available} aria-label={`${player.name} available`} onChange={event => change(player.id, 'available', event.target.checked)} /></td><td><b>#{player.number} {player.name}</b><small>{player.source}</small></td><td>{editNumber(player, 'twoRate', 1, 99)}</td><td>{editNumber(player, 'threeRate', 1, 99)}</td><td>{editNumber(player, 'matchup', -30, 30)}</td><td>{editNumber(player, 'maxTwo', 0, 40)}</td><td>{editNumber(player, 'maxThree', 0, 40)}</td><td>{editNumber(player, 'maxTotal', 0, 40)}</td></tr>)}</tbody></table></div><div className="game-input-footer"><label>Caps and percentages are editable model inputs. Increase Alex Smith's caps or rates only when you have a scouting basis for doing so.</label><button type="button" onClick={() => { setRoster(initialRoster); setTotal(60); setThrees(28); setDecay(0.8) }}>Reset full-game model</button></div></>}</div>
    <p className="game-caveat"><b>What this means:</b> This is the highest expected field-goal scoring allocation <em>under the numbers entered</em>. {decay === 0 ? 'The model assumes a constant make rate as each player takes more shots.' : `The model lowers a player's make rate by ${decay.toFixed(1)} percentage points for each additional shot of the same type.`} This volume effect is an editable assumption, not a measured Ohio State trend. It is a scenario, not a verified best way to win. Defense, turnovers, free throws, rebounds, playing time, real in-game shot-quality changes, and opponent tendencies are not modeled. A true win-probability optimizer needs those inputs and far more shot-location data.</p>
  </section>
}
