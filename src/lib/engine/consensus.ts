import type { Candle, ChartExtraction, ConsensusResult, Direction, Signal, SpecialistResult } from './types'
import { clamp, formatNum } from './utils'

interface ConsensusInput {
  extraction: ChartExtraction
  specialists: SpecialistResult[]
  candles: Candle[]
  support: number | null
  resistance: number | null
}

function dirToSignal(direction: Direction): Signal {
  if (direction === 'CALL') return 'BUY'
  if (direction === 'PUT') return 'SELL'
  return 'HOLD'
}

function isDirectional(r: SpecialistResult): boolean {
  return r.direction === 'CALL' || r.direction === 'PUT'
}

function weightFor(r: SpecialistResult): number {
  // Independence/role weights. Trend+momentum+priceAction+structure are complementary.
  // ML/optional models get limited weight and cannot dominate.
  const base: Record<string, number> = {
    trend: 1.2,
    momentum: 1.0,
    bollinger: 0.9,
    priceAction: 1.2,
    structure: 1.1,
    regime: 0.8,
    ml: 0.8,
    smolvlm: 0.4,
    chronos: 0.4,
    visual: 0.3,
  }
  const b = base[r.id] ?? 0.5
  const qualityFactor = clamp(r.dataQuality / 100, 0.2, 1)
  const confFactor = clamp(r.technicalConfidence / 100, 0.2, 1)
  // blocked/not_trained/unavailable should not contribute as confirmations
  if (r.status !== 'ok') return 0
  return b * qualityFactor * (0.6 + confFactor * 0.4)
}

function get(name: string, specialists: SpecialistResult[]): SpecialistResult | undefined {
  return specialists.find((s) => s.id === name)
}

export function buildConsensus(input: ConsensusInput): ConsensusResult {
  const { extraction, specialists, candles } = input
  const blockReasons: string[] = []
  const reasons: string[] = []
  const conflicts: string[] = []

  // Hard blocks
  if (!extraction.ok || extraction.candles.length < 5) {
    blockReasons.push('Imagem/gráfico insuficiente: não foi possível extrair candles suficientes para análise confiável.')
  }
  if (extraction.qualityScore < 35) {
    blockReasons.push(`Qualidade da imagem baixa (${extraction.qualityScore}%).`)
  }
  if (extraction.candles.length < 20) {
    blockReasons.push(`Poucos candles detectados (${extraction.candles.length}). Indicadores podem ficar não confiáveis.`)
  }
  if (extraction.marketType === 'otc') {
    blockReasons.push('Mercado OTC identificado/selecionado: bloqueio padrão por maior imprevisibilidade (sem confirmação manual explícita).')
  }

  const lastCandle = candles[candles.length - 1]
  if (lastCandle?.possiblyForming) {
    blockReasons.push('Último candle possivelmente em formação; não pode ser usado como confirmação definitiva de entrada.')
  }

  // Data sufficiency by indicators
  const trend = get('trend', specialists)
  const momentum = get('momentum', specialists)
  const boll = get('bollinger', specialists)
  const pa = get('priceAction', specialists)
  const structure = get('structure', specialists)
  const regime = get('regime', specialists)
  const ml = get('ml', specialists)

  const essentialOk = [trend, momentum, boll, pa, structure, regime].filter((s) => s && s.status === 'ok').length
  if (essentialOk < 4) {
    blockReasons.push('Especialistas essenciais insuficientes com dados válidos para formar consenso.')
  }

  // Regime caution
  const regimeMeta = regime?.meta as { avoid?: boolean; avoidReason?: string; regimeLabel?: string } | undefined
  if (regimeMeta?.avoid) {
    blockReasons.push(`Regime desfavorável: ${regimeMeta.avoidReason ?? regimeMeta.regimeLabel ?? 'condição de mercado não ideal'}.`)
  }

  // Evaluate directional agreement
  const evaluable = specialists.filter((s) => s.status === 'ok' && s.id !== 'visual')
  const callVotes = evaluable.filter((s) => s.direction === 'CALL')
  const putVotes = evaluable.filter((s) => s.direction === 'PUT')
  const waitVotes = evaluable.filter((s) => s.direction === 'WAIT')

  let supportScore = 0
  let opposeScore = 0
  let neutralScore = 0

  // Score by direction
  const scoreDirection = (dir: Direction) => {
    let score = 0
    for (const s of evaluable) {
      const w = weightFor(s)
      if (s.direction === dir) score += w
      else if (s.direction === 'WAIT') score += w * 0.15
    }
    return score
  }
  const callScore = scoreDirection('CALL')
  const putScore = scoreDirection('PUT')

  // Determine leading direction
  let direction: Direction = 'WAIT'
  if (callScore > putScore) direction = 'CALL'
  else if (putScore > callScore) direction = 'PUT'

  // Agreement and conflict detection
  for (const s of callVotes) {
    if (direction === 'CALL') supportScore += weightFor(s)
    else if (direction === 'PUT') opposeScore += weightFor(s)
  }
  for (const s of putVotes) {
    if (direction === 'PUT') supportScore += weightFor(s)
    else if (direction === 'CALL') opposeScore += weightFor(s)
  }
  for (const s of waitVotes) neutralScore += weightFor(s)

  const directional = evaluable.filter(isDirectional)
  const dominantCount = direction === 'CALL' ? callVotes.length : direction === 'PUT' ? putVotes.length : 0
  const oppositeCount = direction === 'CALL' ? putVotes.length : direction === 'PUT' ? callVotes.length : 0

  if (oppositeCount > 0 && dominantCount > 0) {
    conflicts.push(`Conflito direcional: ${callVotes.length} especialista(s) apontam CALL, ${putVotes.length} apontam PUT, ${waitVotes.length} aguardam.`)
  }

  // Avoid counting same info repeatedly: require diversity of categories
  const supportingIds = evaluable.filter((s) => s.direction === direction && direction !== 'WAIT').map((s) => s.id)
  const hasTrend = supportingIds.includes('trend')
  const hasMomentum = supportingIds.includes('momentum')
  const hasBB = supportingIds.includes('bollinger')
  const hasPA = supportingIds.includes('priceAction')
  const hasStructure = supportingIds.includes('structure')
  const independentSupportCount = [hasTrend, hasMomentum, hasBB, hasPA, hasStructure].filter(Boolean).length

  // Confirmation rules from prompt
  const trendMeta = trend?.meta as any
  const momMeta = momentum?.meta as any
  const bbMeta = boll?.meta as any
  const paMeta = pa?.meta as any

  const ema20 = typeof trendMeta?.ema20 === 'number' ? trendMeta.ema20 : null
  const ema50 = typeof trendMeta?.ema50 === 'number' ? trendMeta.ema50 : null
  const rsi14 = typeof momMeta?.rsi14 === 'number' ? momMeta.rsi14 : null
  const rsi14Prev = typeof momMeta?.rsi14Prev === 'number' ? momMeta.rsi14Prev : null
  const price = candles[candles.length - 1]?.close ?? null

  const callTrendOk = price !== null && ema20 !== null && ema50 !== null && price > ema20 && price > ema50 && ema20 > ema50
  const putTrendOk = price !== null && ema20 !== null && ema50 !== null && price < ema20 && price < ema50 && ema20 < ema50

  const callMomentumOk = rsi14 !== null && rsi14Prev !== null && rsi14 < 35 && rsi14 > rsi14Prev
  const putMomentumOk = rsi14 !== null && rsi14Prev !== null && rsi14 > 65 && rsi14 < rsi14Prev

  const lastClose = candles[candles.length - 1]?.close ?? null
  const bbLower = typeof bbMeta?.lower === 'number' ? bbMeta.lower : null
  const bbUpper = typeof bbMeta?.upper === 'number' ? bbMeta.upper : null
  const callBBok = !!bbMeta?.lowerRejection || (!!bbMeta?.touchedLower && lastClose !== null && bbLower !== null && lastClose >= bbLower)
  const putBBok = !!bbMeta?.upperRejection || (!!bbMeta?.touchedUpper && lastClose !== null && bbUpper !== null && lastClose <= bbUpper)

  const paPatterns = Array.isArray(paMeta?.patterns) ? paMeta.patterns : []
  const callPAok = paPatterns.some((p: any) => p.direction === 'CALL' && p.confirmed)
  const putPAok = paPatterns.some((p: any) => p.direction === 'PUT' && p.confirmed)

  // Build reasons
  reasons.push(`Especialistas avaliáveis: ${evaluable.length}. CALL: ${callVotes.length}, PUT: ${putVotes.length}, WAIT: ${waitVotes.length}.`)
  reasons.push(`Suporte independente (${direction}): ${independentSupportCount}/5 categorias (tendência, momentum, Bollinger, price action, estrutura).`)
  reasons.push('Calendário econômico: não verificado (sem integração de notícias nesta análise). Não assumir ausência de evento de alto impacto.')

  if (direction === 'CALL') {
    reasons.push(`Confluência CALL: tendência=${callTrendOk ? 'ok' : 'fraca'}, momentum=${callMomentumOk ? 'ok' : 'fraco'}, Bollinger/região=${callBBok ? 'ok' : 'fraca'}, price action=${callPAok ? 'ok' : 'sem gatilho confirmado'}.`)
  } else if (direction === 'PUT') {
    reasons.push(`Confluência PUT: tendência=${putTrendOk ? 'ok' : 'fraca'}, momentum=${putMomentumOk ? 'ok' : 'fraco'}, Bollinger/região=${putBBok ? 'ok' : 'fraca'}, price action=${putPAok ? 'ok' : 'sem gatilho confirmado'}.`)
  }

  // Hard rule: need confirmation and no major contradiction
  let blocked = blockReasons.length > 0
  let finalDirection: Direction = 'WAIT'

  if (!blocked) {
    if (direction === 'CALL') {
      const hasConfirmedTrigger = callPAok && (callBBok || callMomentumOk)
      const hasContext = callTrendOk || hasStructure
      const contradiction = putTrendOk || (putPAok && putBBok)
      if (!hasConfirmedTrigger) blockReasons.push('CALL sem gatilho confirmado (falta rejeição/padrão de price action + confirmação de região/momentum).')
      if (!hasContext) blockReasons.push('CALL sem contexto de tendência/estrutura suficiente.')
      if (independentSupportCount < 3) blockReasons.push('Confluência independente insuficiente para CALL (mínimo 3 categorias).')
      if (contradiction) blockReasons.push('Conflito relevante contra CALL (estrutura/tendência/price action contrária).')
      if (oppositeCount >= 2) blockReasons.push('Muitos especialistas em direção oposta para CALL.')
      if (blockReasons.length === 0) finalDirection = 'CALL'
    } else if (direction === 'PUT') {
      const hasConfirmedTrigger = putPAok && (putBBok || putMomentumOk)
      const hasContext = putTrendOk || hasStructure
      const contradiction = callTrendOk || (callPAok && callBBok)
      if (!hasConfirmedTrigger) blockReasons.push('PUT sem gatilho confirmado (falta rejeição/padrão de price action + confirmação de região/momentum).')
      if (!hasContext) blockReasons.push('PUT sem contexto de tendência/estrutura suficiente.')
      if (independentSupportCount < 3) blockReasons.push('Confluência independente insuficiente para PUT (mínimo 3 categorias).')
      if (contradiction) blockReasons.push('Conflito relevante contra PUT (estrutura/tendência/price action contrária).')
      if (oppositeCount >= 2) blockReasons.push('Muitos especialistas em direção oposta para PUT.')
      if (blockReasons.length === 0) finalDirection = 'PUT'
    } else {
      blockReasons.push('Sem direção dominante entre os especialistas.')
    }
  }

  blocked = blockReasons.length > 0 || finalDirection === 'WAIT'
  if (finalDirection === 'WAIT' && !reasons.some((r) => r.includes('WAIT'))) {
    reasons.push('Decisão final: WAIT (aguardar). Melhor não operar sem confluência validada.')
  }

  // Setup quality (NOT win probability)
  const supportTotal = supportScore + opposeScore + neutralScore
  const agreementRatio = supportTotal > 0 ? supportScore / supportTotal : 0
  const conflictPenalty = oppositeCount * 8 + conflicts.length * 5
  const qualityPenalty = clamp((60 - extraction.qualityScore) * 0.6, 0, 20)
  let setupQuality = Math.round(
    25 +
      agreementRatio * 35 +
      independentSupportCount * 8 +
      (finalDirection !== 'WAIT' ? 10 : 0) -
      conflictPenalty -
      qualityPenalty,
  )
  setupQuality = clamp(setupQuality, 0, 95)
  if (blocked) setupQuality = Math.min(setupQuality, 55)

  // Statistical probability only from ML when trained
  const mlMeta = ml?.meta as any
  const statisticalProbability = ml && ml.status === 'ok' && typeof mlMeta?.pUp === 'number'
    ? (finalDirection === 'CALL' ? mlMeta.pUp : finalDirection === 'PUT' ? 1 - mlMeta.pUp : null)
    : null

  const confidenceLabel = statisticalProbability != null
    ? `Qualidade do setup ${setupQuality}/100; probabilidade estatística do modelo local ${(statisticalProbability * 100).toFixed(1)}% (não é garantia).`
    : `Qualidade do setup ${setupQuality}/100 (sem probabilidade estatística validada).`

  // Entry/expiration suggestions only when validated
  let entryWindow: string | null = null
  let expirationSuggestion: string | null = null
  let expirationBasis: string | null = null

  if (!blocked && finalDirection !== 'WAIT') {
    // Only suggest a window; never promise immediate entry
    entryWindow = extraction.timeframe === 'M1'
      ? 'Aguardar confirmação do próximo candle fechado (janela de avaliação: 1 minuto). Não entrar em candle em formação.'
      : extraction.timeframe === 'M5'
        ? 'Aguardar confirmação do próximo candle fechado (janela de avaliação: 5 minutos). Não entrar em candle em formação.'
        : 'Aguardar confirmação do próximo candle fechado no timeframe do gráfico. Timeframe não identificado automaticamente.';

    // Expiration recommendation (aligned to timeframe/candle). Not a guarantee of win.
    if (extraction.timeframe === 'M1') {
      expirationSuggestion = '1 minuto (1 candle) após confirmação de entrada'
      expirationBasis = 'Base: timeframe M1 identificado/selecionado. Sugestão alinhada a 1 candle. Sem garantia estatística de acerto.'
    } else if (extraction.timeframe === 'M5') {
      expirationSuggestion = '5 minutos (1 candle) após confirmação de entrada'
      expirationBasis = 'Base: timeframe M5 identificado/selecionado. Sugestão alinhada a 1 candle. Sem garantia estatística de acerto.'
    } else {
      expirationSuggestion = '1 min (M1) ou 5 min (M5), conforme o timeframe do gráfico'
      expirationBasis = 'Timeframe não identificado automaticamente na imagem. Confirme o timeframe do gráfico antes de executar e use expiração de 1 candle (M1=1min, M5=5min). Sem garantia estatística de acerto.'
    }
  }

  const consensus: ConsensusResult = {
    signal: dirToSignal(finalDirection),
    direction: finalDirection,
    setupQuality,
    statisticalProbability,
    confidenceLabel,
    blocked,
    blockReasons: blocked ? Array.from(new Set(blockReasons)) : [],
    reasons,
    conflicts,
    agreementCount: dominantCount,
    totalEvaluated: evaluable.length,
    supportScore: Number(supportScore.toFixed(2)),
    opposeScore: Number(opposeScore.toFixed(2)),
    neutralScore: Number(neutralScore.toFixed(2)),
    entryWindow,
    expirationSuggestion,
    expirationBasis,
  }

  return consensus
}
