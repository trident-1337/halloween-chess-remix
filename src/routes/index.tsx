import { useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { Chess, type PieceSymbol, type Square } from 'chess.js'
import { RotateCcw, Volume2, VolumeX, Flag, CircleHelp } from 'lucide-react'

export const Route = createFileRoute('/')({
  head: () => ({ meta: [{ title: 'BLUNDER — Chess with Levy' }, { name: 'description', content: 'Play a game of chess against Levy. Keep your cool as the board gets stranger.' }] }),
  component: ChessGame,
})

const symbols: Record<string, string> = { wk: '♔', wq: '♕', wr: '♖', wb: '♗', wn: '♘', wp: '♙', bk: '♚', bq: '♛', br: '♜', bb: '♝', bn: '♞', bp: '♟' }
const value: Record<PieceSymbol, number> = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 }
const remarks = ['Interesting choice. Let’s call it… experimental.', 'You just left that piece hanging. Did you mean to?', 'I saw that. The whole board saw that.', 'You keep making the same mistake. I keep noticing.', 'Stop looking at the clock. Look at your king.', 'You can still resign. I can wait.']
const files = 'abcdefgh'
function material(g: Chess, color: 'w' | 'b') { return g.board().flat().reduce((sum, p) => sum + (p?.color === color ? value[p.type] : 0), 0) }
function evaluate(g: Chess) {
  if (g.isCheckmate()) return g.turn() === 'b' ? 100000 : -100000
  let score = material(g, 'w') - material(g, 'b')
  for (const row of g.board()) for (const p of row) if (p) {
    const sign = p.color === 'w' ? 1 : -1
    const rank = Number(p.square[1])
    if (p.type === 'p') score += sign * (rank >= 4 && rank <= 5 ? 18 : Math.max(0, (p.color === 'w' ? rank - 2 : 7 - rank)) * 5)
    if (p.type === 'n' || p.type === 'b') {
      if ('cd'.includes(p.square[0])) score += sign * 18
      if ((p.type === 'n' && (rank === 1 || rank === 8)) || (p.type === 'b' && (rank === 1 || rank === 8))) score -= sign * 12
    }
    if (p.type === 'k' && g.history().length < 24 && (p.square[0] === 'e')) score -= sign * 18
  }
  if (g.isCheck()) score += g.turn() === 'b' ? 36 : -36
  return score
}
function minimax(g: Chess, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || g.isGameOver()) return evaluate(g)
  const maximizing = g.turn() === 'b'
  let best = maximizing ? -Infinity : Infinity
  for (const move of g.moves({ verbose: true })) {
    const next = new Chess(g.fen())
    next.move(move)
    const score = minimax(next, depth - 1, alpha, beta)
    if (maximizing) { best = Math.max(best, score); alpha = Math.max(alpha, best) }
    else { best = Math.min(best, score); beta = Math.min(beta, best) }
    if (beta <= alpha) break
  }
  return best
}
function getBotMove(g: Chess, depth: number) {
  const moves = g.moves({ verbose: true })
  let best = -Infinity
  let pick = moves[0]
  for (const move of moves) {
    const next = new Chess(g.fen()); next.move(move)
    const score = minimax(next, depth - 1, -Infinity, Infinity) + Math.random() * 1.5
    if (score > best) { best = score; pick = move }
  }
  return pick
}
function ChessGame() {
  const [game, setGame] = useState(() => new Chess())
  const [selected, setSelected] = useState<Square | null>(null)
  const [thinking, setThinking] = useState(false)
  const [blunders, setBlunders] = useState(0)
  const [pressure, setPressure] = useState(0)
  const [message, setMessage] = useState('Hey, welcome in. Let’s play some chess.')
  const [muted, setMuted] = useState(true)
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null)
  const audioRef = useRef<AudioContext | null>(null)
  const targets = useMemo(() => selected ? game.moves({ square: selected, verbose: true }).map(m => m.to) : [], [selected, game])
  const moves = game.history({ verbose: true }), board = game.board(), finished = game.isGameOver()
  const whiteLead = material(game, 'w') - material(game, 'b')
  const anger = Math.min(8, blunders + (whiteLead >= 500 ? 4 : whiteLead >= 250 ? 3 : whiteLead >= 120 ? 2 : 0) + pressure)
  const level = Math.min(4, Math.floor(anger / 2))
  useEffect(() => () => { void audioRef.current?.close() }, [])
  function sound() {
    if (muted) return
    const Ctx = window.AudioContext
    if (!Ctx) return
    const ctx = audioRef.current ?? new Ctx(); audioRef.current = ctx
    const osc = ctx.createOscillator(), gain = ctx.createGain()
    osc.type = 'sawtooth'; osc.frequency.setValueAtTime(180 + level * 70, ctx.currentTime); osc.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + .24)
    gain.gain.setValueAtTime(.055, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .25)
    osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + .26)
  }
  useEffect(() => {
    if (!thinking || game.turn() !== 'b' || finished) return
    const timer = window.setTimeout(() => {
      const move = getBotMove(game, anger >= 4 || whiteLead >= 180 ? 4 : 3)
      if (move) { game.move(move); setLastMove({ from: move.from, to: move.to }); setGame(new Chess(game.fen())); setMessage(level > 1 ? remarks[Math.min(remarks.length - 1, level + 1)] : move.captured ? 'Takes. Pretty clean.' : 'Your move.') }
      setThinking(false)
    }, 500 + level * 140)
    return () => window.clearTimeout(timer)
  }, [thinking, game, finished, level])
  function choose(square: Square) {
    if (thinking || finished) return
    const piece = game.get(square)
    if (selected && targets.includes(square)) {
      const before = material(game, 'w') - material(game, 'b')
      const played = game.move({ from: selected, to: square, promotion: 'q' })
      if (!played) return
      const hanging = game.moves({ verbose: true }).some(m => m.captured && value[m.captured] >= value.p)
      const after = material(game, 'w') - material(game, 'b')
      const mistake = hanging || (before - after > 100 && !played.captured)
      const nextLevel = Math.min(8, blunders + (mistake ? 1 : 0))
      if (mistake) { setBlunders(nextLevel); setMessage(remarks[Math.min(remarks.length - 1, nextLevel - 1)]); sound() }
      else {
        const leadAfterMove = material(game, 'w') - material(game, 'b')
        if (leadAfterMove >= 120) setPressure(v => Math.min(4, v + 1))
        setMessage(played.san + (game.isCheck() ? ' — check.' : ''))
      }
      setLastMove({ from: played.from, to: played.to }); setGame(new Chess(game.fen())); setSelected(null); setThinking(true); return
    }
    if (piece?.color === 'w') setSelected(square); else setSelected(null)
  }
  function reset() { setGame(new Chess()); setSelected(null); setThinking(false); setBlunders(0); setPressure(0); setLastMove(null); setMessage('Hey, welcome in. Let’s play some chess.') }
  const status = finished ? (game.isCheckmate() ? (game.turn() === 'w' ? 'Checkmate — Levy wins' : 'Checkmate — you win') : 'Draw game') : game.isCheck() ? 'Check' : thinking ? 'Levy is thinking…' : 'Your move'
  return <main className={`game-stage min-h-dvh bg-background text-foreground horror-${level} ${level >= 3 ? 'horror-shake' : ''}`}>
    {level >= 1 && <div aria-hidden="true" className={`signal-noise signal-level-${level}`} />}
    <div className="mx-auto max-w-[1080px] px-3 pb-8 pt-3 sm:px-6 sm:pt-6">
      <header className="mb-4 flex items-center justify-between border-b border-border/70 pb-3"><div className="flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-md bg-primary text-sm font-black text-primary-foreground">B</span><span className="text-sm font-bold tracking-tight">BLUNDER<span className="text-muted-foreground">.chess</span></span></div><div className="flex items-center gap-2"><button aria-label={muted ? 'Turn sound on' : 'Mute sound'} onClick={() => setMuted(v => !v)} className="grid h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition hover:bg-secondary active:scale-95">{muted ? <VolumeX size={17}/> : <Volume2 size={17}/>}</button><button onClick={reset} className="flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-xs font-semibold transition hover:bg-secondary active:scale-95"><RotateCcw size={14}/> New game</button></div></header>
      <div className="mb-4 flex items-center justify-between"><div><p className="text-[11px] font-semibold uppercase tracking-[.2em] text-muted-foreground">Friendly game · White</p><h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Play Levy</h1></div><button onClick={() => setMessage('Make legal moves, protect your pieces, and try to checkmate the black king.')} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><CircleHelp size={15}/> How to play</button></div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,620px)_minmax(260px,1fr)] lg:items-start">
        <section className="min-w-0" aria-label="Chess game"><div className="mb-2 flex items-center gap-3 rounded-xl border border-border bg-card p-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-secondary text-3xl">♟</div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className="font-semibold">Levy Rozman</span><span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">BOT</span><span className="ml-auto text-xs text-muted-foreground">♟ 1200</span></div><p className="mt-0.5 text-xs text-muted-foreground">{thinking ? 'Thinking' : status}</p></div><span className={`h-2 w-2 rounded-full ${thinking ? 'animate-pulse bg-primary' : 'bg-emerald-500'}`}/></div>
          <div className="board-frame overflow-hidden rounded-md shadow-xl"><div className="grid aspect-square grid-cols-8 overflow-hidden" role="grid" aria-label="Chessboard">
            {board.flatMap((row, r) => row.map((piece, c) => {
              const square = `${files[c]}${8-r}` as Square, target = targets.includes(square), chosen = selected === square
              const checked = piece?.type === 'k' && piece.color === game.turn() && game.isCheck(), previous = lastMove?.from === square || lastMove?.to === square
              return <button key={square} role="gridcell" aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}${target ? ', legal move' : ''}`} onClick={() => choose(square)} className={`board-square relative flex aspect-square items-center justify-center select-none focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${((r+c)%2===0) ? 'square-light' : 'square-dark'} ${previous ? 'square-last' : ''} ${chosen ? 'square-selected' : ''} ${checked ? 'square-check' : ''}`}>
                {piece && <span className={`piece ${piece.color === 'w' ? 'piece-white' : 'piece-black'} ${level >= 3 && (r+c)%4===0 ? 'piece-warp' : ''}`} aria-hidden="true">{symbols[`${piece.color}${piece.type}`]}</span>}
                {target && <span className={`pointer-events-none absolute z-[2] ${piece ? 'inset-[7%] rounded-full border-[3px] border-black/20' : 'h-[27%] w-[27%] rounded-full bg-black/20'}`}/>}
                {c === 0 && <span className={`absolute left-1 top-0.5 z-[3] text-[clamp(8px,2.2vw,12px)] font-bold ${((r+c)%2===0) ? 'text-[#739552]' : 'text-[#ebecd0]'}`}>{8-r}</span>}
                {r === 7 && <span className={`absolute bottom-0 right-1 z-[3] text-[clamp(8px,2.2vw,12px)] font-bold ${((r+c)%2===0) ? 'text-[#739552]' : 'text-[#ebecd0]'}`}>{files[c]}</span>}
              </button>
            }))}
          </div></div><div className="mt-2 flex items-center justify-between px-1 text-xs text-muted-foreground"><span>{status}</span><span>{game.isCheck() ? '♚ King in check' : `${moves.length} half-moves`}</span></div>
        </section>
        <aside className="flex flex-col gap-3"><div className={`commentary rounded-xl border border-border bg-card p-4 ${level >= 2 ? 'commentary-haunted' : ''}`}><div className="mb-3 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-full bg-secondary text-2xl">♟</div><div><p className="text-sm font-semibold">Levy Rozman</p><p className="text-[11px] text-muted-foreground">Chess streamer · Opponent</p></div><span className="ml-auto rounded-full border border-border px-2 py-1 text-[10px] text-muted-foreground">LIVE</span></div><p className="min-h-[48px] border-l-2 border-primary pl-3 text-sm leading-relaxed">“{message}”</p><div className="mt-4 border-t border-border pt-3"><div className="mb-1 flex justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"><span>Composure</span><span>{level === 0 ? 'All good' : level < 2 ? 'A little tense' : level < 4 ? 'Something’s off' : 'Unsettling'}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all duration-700" style={{ width: `${Math.max(7, 100-blunders*12)}%` }}/></div></div></div>
          <div className="rounded-xl border border-border bg-card p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Moves</h2><span className="font-mono text-[11px] text-muted-foreground">{Math.ceil(moves.length/2)} turns</span></div><div className="max-h-48 overflow-y-auto font-mono text-xs">{moves.length ? <div className="grid grid-cols-[32px_1fr_1fr] gap-x-2 gap-y-1">{Array.from({ length: Math.ceil(moves.length/2) }, (_, i) => <div className="contents" key={i}><span className="py-1 text-muted-foreground">{i+1}.</span><span className="rounded px-2 py-1 text-foreground odd:bg-secondary/60">{moves[i*2]?.san}</span><span className="rounded px-2 py-1 text-foreground odd:bg-secondary/60">{moves[i*2+1]?.san}</span></div>)}</div> : <p className="py-6 text-center text-muted-foreground">Your opening move goes here.</p>}</div></div>
          <div className="rounded-xl border border-border/70 bg-card/60 p-3 text-xs text-muted-foreground"><p className="mb-1 flex items-center gap-2 font-semibold text-foreground"><Flag size={13}/> Quick tip</p>Select a piece to see legal moves. Captures, check, castling, and en passant follow standard rules.</div>
        </aside>
      </div><footer className="mt-6 text-center text-[10px] tracking-wide text-muted-foreground">A small chess game. Keep your pieces close.</footer>
    </div>
  </main>
}
