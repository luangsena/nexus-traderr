import type { Candle, SpecialistResult, Evidence, VisualIndicatorRecognition } from './types'
import { clamp, formatNum } from './utils'

interface PatternHit {
  name: string
  direction: 'CALL' | 'PUT' | 'WAIT'
  confidence: number
  confirmed: boolean
  detail: string
}

function isDoji(c: Candle): boolean {
  return c.range > 0 && c.body / c.range <= 0.12
}

function isHammer(c: Candle): boolean {
  if (c.range <= 0) return false
  return c.lowerWick >= c.body * 2 && c.upperWick <= c.body * 0.8 && c.body / c.range >= 0.08 && c.body / c.range <= 0.45
}

function isInvertedHammer(c: Candle): boolean {
  if (c.range <= 0) return false
  return c.upperWick >= c.body * 2 && c.lowerWick <= c.body * 0.8 && c.body / c.range >= 0.08 && c.body / c.range <= 0.45
}

function isShootingStar(c: Candle): boolean {
  if (c.range <= 0) return false
  return c.upperWick >= c.body * 2.2 && c.lowerWick <= c.body * 0.6 && c.close < c.open + c.range * 0.35
}

function isBullishEngulfing(prev: Candle, curr: Candle): boolean {
  return prev.color === 'red' && curr.color === 'green' && curr.open <= prev.close && curr.close >= prev.open && curr.body > prev.body * 1.05
}

function isBearishEngulfing(prev: Candle, curr: Candle): boolean {
  return prev.color === 'green' && curr.color === 'red' && curr.open >= prev.close && curr.close <= prev.open && curr.body > prev.body * 1.05
}

function isPinBarBull(c: Candle): boolean {
  if (c.range <= 0) return false
  return c.lowerWick >= c.range * 0.6 && c.body <= c.range * 0.35 && c.upperWick <= c.range * 0.25
}

function isPinBarBear(c: Candle): boolean {
  if (c.range <= 0) return false
  return c.upperWick >= c.range * 0.6 && c.body <= c.range * 0.35 && c.lowerWick <= c.range * 0.25
}

function isInsideBar(prev: Candle, curr: Candle): boolean {
  return curr.high <= prev.high && curr.low >= prev.low
}

function isOutsideBar(prev: Candle, curr: Candle): boolean {
  return curr.high >= prev.high && curr.low <= prev.low && curr.range > prev.range * 1.05
}

function isStrongBull(c: Candle): boolean {
  return c.color === 'green' && c.range > 0 && c.body / c.range >= 0.65 && c.upperWick / c.range <= 0.2
}

function isStrongBear(c: Candle): boolean {
  return c.color === 'red' && c.range > 0 && c.body / c.range >= 0.65 && c.lowerWick / c.range <= 0.2
}

function recentRange(candles: Candle[], n: number): { high: number; low: number } | null {
  const slice = candles.slice(-n)
  if (slice.length < 3) return null
  return { high: Math.max(...slice.map((c) => c.high)), low: Math.min(...slice.map((c) => c.low)) }
}

export function analyzePriceAction(candles: Candle[], visual?: VisualIndicatorRecognition | null): SpecialistResult {
  const evidences: Evidence[] = []
  const missing: string[] = []
  const patterns: PatternHit[] = []

  if (candles.length < 3) {
    return {
      id: 'priceAction',
      name: 'IA 05 — Price Action',
      role: 'Leitura de candles, rejeições e padrões geométricos',
      status: 'blocked',
      direction: 'WAIT',
      technicalConfidence: 0,
      dataQuality: 10,
      evidences,
      missing: ['Poucos candles para análise de price action.'],
      justification: 'Candles insuficientes para identificar padrões com segurança.',
    }
  }

  const curr = candles[candles.length - 1]
  const prev = candles[candles.length - 2]
  const beforePrev = candles[candles.length - 3]
  const context = candles.slice(-8, -1)
  const local = recentRange(candles.slice(-20, -1), 10)

  // Context helpers
  const recentDown = context.length >= 3 && context[context.length - 1].close < context[0].close
  const recentUp = context.length >= 3 && context[context.length - 1].close > context[0].close

  if (isDoji(curr)) {
    patterns.push({
      name: 'Doji',
      direction: 'WAIT',
      confidence: 55,
      confirmed: true,
      detail: 'Corpo muito pequeno em relação ao range (indecisão). Não é gatilho direcional sozinho.',
    })
  }

  if (isHammer(curr)) {
    const confirmed = recentDown || curr.lowerWick > curr.range * 0.55
    patterns.push({
      name: 'Martelo',
      direction: 'CALL',
      confidence: confirmed ? 72 : 58,
      confirmed,
      detail: `Sombra inferior longa (${formatNum(curr.lowerWick / Math.max(curr.body, 0.0001), 2)}x corpo) com pequena sombra superior.${confirmed ? ' Contexto de queda/rejeição presente.' : ' Contexto de confirmação limitado.'}`,
    })
  }

  if (isInvertedHammer(curr)) {
    patterns.push({
      name: 'Martelo invertido',
      direction: 'CALL',
      confidence: recentDown ? 60 : 50,
      confirmed: recentDown,
      detail: `Sombra superior longa com corpo pequeno próximo à mínima.${recentDown ? ' Pode sinalizar rejeição de baixa após queda, mas precisa confirmação no próximo candle.' : ' Sem contexto de queda claro; formação incompleta.'}`,
    })
  }

  if (isShootingStar(curr)) {
    const confirmed = recentUp
    patterns.push({
      name: 'Estrela cadente',
      direction: 'PUT',
      confidence: confirmed ? 72 : 58,
      confirmed,
      detail: `Sombra superior longa (${formatNum(curr.upperWick / Math.max(curr.body, 0.0001), 2)}x corpo) com fechamento próximo à mínima.${confirmed ? ' Contexto de alta/rejeição presente.' : ' Contexto de confirmação limitado.'}`,
    })
  }

  if (isBullishEngulfing(prev, curr)) {
    patterns.push({
      name: 'Engolfo de alta',
      direction: 'CALL',
      confidence: 78,
      confirmed: true,
      detail: 'Candle verde atual engolfa o corpo do candle vermelho anterior.',
    })
  }

  if (isBearishEngulfing(prev, curr)) {
    patterns.push({
      name: 'Engolfo de baixa',
      direction: 'PUT',
      confidence: 78,
      confirmed: true,
      detail: 'Candle vermelho atual engolfa o corpo do candle verde anterior.',
    })
  }

  if (isPinBarBull(curr)) {
    patterns.push({
      name: 'Pin Bar comprador',
      direction: 'CALL',
      confidence: recentDown ? 75 : 62,
      confirmed: recentDown,
      detail: 'Longa rejeição inferior com corpo pequeno na parte superior do candle.',
    })
  }
  if (isPinBarBear(curr)) {
    patterns.push({
      name: 'Pin Bar vendedor',
      direction: 'PUT',
      confidence: recentUp ? 75 : 62,
      confirmed: recentUp,
      detail: 'Longa rejeição superior com corpo pequeno na parte inferior do candle.',
    })
  }

  if (isInsideBar(prev, curr)) {
    patterns.push({
      name: 'Inside Bar',
      direction: 'WAIT',
      confidence: 55,
      confirmed: true,
      detail: 'Candle atual contido no range do anterior (compressão/indecisão). Aguardar rompimento confirmado.',
    })
  }
  if (isOutsideBar(prev, curr)) {
    const dir = curr.color === 'green' ? 'CALL' : curr.color === 'red' ? 'PUT' : 'WAIT'
    patterns.push({
      name: 'Outside Bar',
      direction: dir,
      confidence: 60,
      confirmed: curr.body > prev.body,
      detail: 'Candle atual rompeu máximas e mínimas do anterior (expansão de volatilidade).',
    })
  }

  if (isStrongBull(curr)) {
    patterns.push({
      name: 'Candle de força compradora',
      direction: 'CALL',
      confidence: 68,
      confirmed: true,
      detail: 'Corpo verde dominante com fechamento próximo à máxima.',
    })
  }
  if (isStrongBear(curr)) {
    patterns.push({
      name: 'Candle de força vendedora',
      direction: 'PUT',
      confidence: 68,
      confirmed: true,
      detail: 'Corpo vermelho dominante com fechamento próximo à mínima.',
    })
  }

  // Rejection / false breakout heuristics
  if (local) {
    const brokeAbove = prev.high > local.high && curr.close < local.high
    const brokeBelow = prev.low < local.low && curr.close > local.low
    if (brokeAbove) {
      patterns.push({
        name: 'Falso rompimento de alta',
        direction: 'PUT',
        confidence: 70,
        confirmed: true,
        detail: 'Rompimento acima de máxima recente seguido por fechamento de volta para dentro do range.',
      })
    }
    if (brokeBelow) {
      patterns.push({
        name: 'Falso rompimento de baixa',
        direction: 'CALL',
        confidence: 70,
        confirmed: true,
        detail: 'Rompimento abaixo de mínima recente seguido por fechamento de volta para dentro do range.',
      })
    }
  }

  // Rejection candles
  if (curr.upperWick > curr.range * 0.45 && curr.close < curr.open + curr.range * 0.45) {
    patterns.push({
      name: 'Rejeição superior',
      direction: 'PUT',
      confidence: 60,
      confirmed: curr.upperWick > curr.body * 1.5,
      detail: 'Sombra superior relevante indicando rejeição de preços altos.',
    })
  }
  if (curr.lowerWick > curr.range * 0.45 && curr.close > curr.open - curr.range * 0.45) {
    patterns.push({
      name: 'Rejeição inferior',
      direction: 'CALL',
      confidence: 60,
      confirmed: curr.lowerWick > curr.body * 1.5,
      detail: 'Sombra inferior relevante indicando rejeição de preços baixos.',
    })
  }

  // Visual indicator context (complementary): combine candle patterns with EMA/BB regions
  if (visual) {
    const vb = visual.bollingerVisual
    const va = visual.emaAlignment
    if (vb.rejectionLower && (isHammer(curr) || isPinBarBull(curr) || isBullishEngulfing(prev, curr))) {
      patterns.push({ name: 'Confluência visual: rejeição BB inferior + candle comprador', direction: 'CALL', confidence: 78, confirmed: true, detail: 'Rejeição visual na banda inferior combinada com padrão de candle comprador.' })
    }
    if (vb.rejectionUpper && (isShootingStar(curr) || isPinBarBear(curr) || isBearishEngulfing(prev, curr))) {
      patterns.push({ name: 'Confluência visual: rejeição BB superior + candle vendedor', direction: 'PUT', confidence: 78, confirmed: true, detail: 'Rejeição visual na banda superior combinada com padrão de candle vendedor.' })
    }
    if (va.priceAboveEma20 === true && va.priceAboveEma50 === true && isBullishEngulfing(prev, curr)) {
      patterns.push({ name: 'Confluência visual: engolfo de alta acima das EMAs', direction: 'CALL', confidence: 74, confirmed: true, detail: 'Engolfo de alta com preço acima das EMAs reconhecidas visualmente.' })
    }
    if (va.priceAboveEma20 === false && va.priceAboveEma50 === false && isBearishEngulfing(prev, curr)) {
      patterns.push({ name: 'Confluência visual: engolfo de baixa abaixo das EMAs', direction: 'PUT', confidence: 74, confirmed: true, detail: 'Engolfo de baixa com preço abaixo das EMAs reconhecidas visualmente.' })
    }
  }

  // Deduplicate by name keeping highest confidence
  const dedup = new Map<string, PatternHit>()
  for (const p of patterns) {
    const existing = dedup.get(p.name)
    if (!existing || p.confidence > existing.confidence) dedup.set(p.name, p)
  }
  const finalPatterns = Array.from(dedup.values())

  evidences.push({ label: 'Candle atual', value: `${curr.color.toUpperCase()} O:${formatNum(curr.open, 4)} H:${formatNum(curr.high, 4)} L:${formatNum(curr.low, 4)} C:${formatNum(curr.close, 4)}` })
  evidences.push({ label: 'Corpo/Range', value: `${formatNum((curr.body / Math.max(curr.range, 0.0001)) * 100, 1)}%` })
  evidences.push({ label: 'Padrões detectados', value: finalPatterns.length > 0 ? finalPatterns.map((p) => p.name).join(', ') : 'Nenhum padrão forte' })

  let bullPoints = 0
  let bearPoints = 0
  for (const p of finalPatterns) {
    const weight = (p.confidence / 100) * (p.confirmed ? 1 : 0.55)
    if (p.direction === 'CALL') bullPoints += weight
    if (p.direction === 'PUT') bearPoints += weight
  }

  const diff = Math.abs(bullPoints - bearPoints)
  let direction: SpecialistResult['direction'] = 'WAIT'
  if (finalPatterns.length === 0 || diff < 0.35) {
    direction = 'WAIT'
  } else if (bullPoints > bearPoints) {
    direction = 'CALL'
  } else {
    direction = 'PUT'
  }

  // If doji/inside bar dominates without confirmation, keep WAIT
  const hasIndecision = finalPatterns.some((p) => p.name === 'Doji' || p.name === 'Inside Bar')
  const hasConfirmedDirectional = finalPatterns.some((p) => p.confirmed && (p.direction === 'CALL' || p.direction === 'PUT'))
  if (hasIndecision && !hasConfirmedDirectional) {
    direction = 'WAIT'
  }

  if (visual) {
    const recognized = visual.indicators.filter(i => i.status !== 'NAO_IDENTIFICADO').length
    evidences.push({ label: 'Contexto visual de indicadores', value: `${recognized} indicador(es) reconhecido(s)` })
  }

  const dataQuality = clamp(Math.round(candles.length >= 20 ? 95 : candles.length >= 10 ? 75 : 45), 0, 100)
  const technicalConfidence = clamp(Math.round(45 + diff * 18 + (hasConfirmedDirectional ? 8 : 0)), 0, 92)

  const justification = finalPatterns.length === 0
    ? 'Nenhum padrão de candle com critério geométrico suficiente foi confirmado no candle atual.'
    : finalPatterns.map((p) => `${p.name}: ${p.detail}`).join(' | ')

  return {
    id: 'priceAction',
    name: 'IA 05 — Price Action',
    role: 'Padrões de candles, rejeições e rompimentos falsos',
    status: 'ok',
    direction,
    technicalConfidence,
    dataQuality,
    evidences,
    missing,
    justification,
    meta: {
      patterns: finalPatterns,
      bullPoints,
      bearPoints,
      current: { color: curr.color, bodyPct: curr.body / Math.max(curr.range, 0.0001) },
    },
  }
}
