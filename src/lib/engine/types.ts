export type Signal = 'BUY' | 'SELL' | 'HOLD'

export type Direction = 'CALL' | 'PUT' | 'WAIT'

export type Timeframe = 'M1' | 'M5' | 'UNKNOWN'

export type SpecialistId =
  | 'visual'
  | 'trend'
  | 'momentum'
  | 'bollinger'
  | 'priceAction'
  | 'structure'
  | 'regime'
  | 'ml'
  | 'smolvlm'
  | 'chronos'

export type SpecialistStatus = 'ok' | 'blocked' | 'unavailable' | 'not_trained' | 'skipped'

export interface Evidence {
  label: string
  value: string
  detail?: string
}

export interface SpecialistResult {
  id: SpecialistId
  name: string
  role: string
  status: SpecialistStatus
  direction: Direction
  /** Technical confidence based on internal rule quality (0-100). NOT a win-rate prediction. */
  technicalConfidence: number
  /** 0-100: quality/completeness of data this specialist received. */
  dataQuality: number
  evidences: Evidence[]
  missing: string[]
  justification: string
  /** Extra machine-readable payload for consensus/debug. */
  meta?: Record<string, unknown>
}

export interface Candle {
  index: number
  x: number
  open: number
  high: number
  low: number
  close: number
  bodyTop: number
  bodyBottom: number
  wickTop: number
  wickBottom: number
  color: 'green' | 'red' | 'doji'
  range: number
  body: number
  upperWick: number
  lowerWick: number
  /** true when candle appears cut at chart edge (possibly still forming) */
  possiblyForming: boolean
}

export interface ChartExtraction {
  ok: boolean
  imageWidth: number
  imageHeight: number
  chartArea: { x: number; y: number; width: number; height: number } | null
  candles: Candle[]
  /** Normalized price bounds used when no axis scale could be read. */
  priceMin: number
  priceMax: number
  scale: 'pixel-normalized' | 'axis-estimated'
  timeframe: Timeframe
  timeframeReason: string
  asset: string | null
  marketType: 'standard' | 'otc' | 'unknown'
  qualityScore: number
  qualityIssues: string[]
  notes: string[]
}

export interface IndicatorSnapshot {
  ema20: number | null
  ema50: number | null
  ema100: number | null
  ema20Prev: number | null
  ema50Prev: number | null
  emaSlope20: number | null
  emaSlope50: number | null
  rsi14: number | null
  rsi7: number | null
  rsi14Prev: number | null
  rsi7Prev: number | null
  bb: {
    period: number
    stdDev: number
    upper: number
    middle: number
    lower: number
    bandwidth: number
    percentB: number
  } | null
  atr14: number | null
  adx14: number | null
}

export type IndicatorRecognitionStatus = 'IDENTIFICADO' | 'PARCIAL' | 'NAO_IDENTIFICADO'

export interface RecognizedIndicatorLine {
  name: string
  indicator: 'EMA20' | 'EMA50' | 'EMA100' | 'EMA200' | 'BB_UPPER' | 'BB_MIDDLE' | 'BB_LOWER' | 'RSI' | 'RSI_OB' | 'RSI_OS' | 'UNKNOWN'
  expectedColor: string
  detectedColor: string | null
  region: 'main_chart' | 'rsi_panel' | 'unknown'
  continuity: number // 0-100
  quality: number // 0-100
  status: IndicatorRecognitionStatus
  pointsCount: number
  slope: number | null
  yMean: number | null
  yLast: number | null
  notes: string[]
}

export interface VisualIndicatorRecognition {
  engine: 'NEXUS COLOR RECOGNITION ENGINE'
  status: 'ok' | 'partial' | 'unavailable'
  overallQuality: number
  notes: string[]
  warnings: string[]
  indicators: RecognizedIndicatorLine[]
  emaAlignment: {
    ema20AboveEma50: boolean | null
    ema20AboveEma100: boolean | null
    ema50AboveEma100: boolean | null
    priceAboveEma20: boolean | null
    priceAboveEma50: boolean | null
    ema20Slope: 'up' | 'down' | 'flat' | null
    ema50Slope: 'up' | 'down' | 'flat' | null
    ema100Slope: 'up' | 'down' | 'flat' | null
    separation: 'wide' | 'moderate' | 'tight' | null
    cross20_50: 'bullish' | 'bearish' | 'none' | null
    cross50_100: 'bullish' | 'bearish' | 'none' | null
  }
  bollingerVisual: {
    upperDetected: boolean
    middleDetected: boolean
    lowerDetected: boolean
    priceNearUpper: boolean | null
    priceNearLower: boolean | null
    priceOutsideUpper: boolean | null
    priceOutsideLower: boolean | null
    squeeze: boolean | null
    expansion: boolean | null
    rejectionUpper: boolean | null
    rejectionLower: boolean | null
    walkingUpper: boolean | null
    walkingLower: boolean | null
  }
  rsiVisual: {
    rsiLineDetected: boolean
    overboughtLineDetected: boolean
    oversoldLineDetected: boolean
    position: 'above_70' | 'near_70' | 'between' | 'near_30' | 'below_30' | 'unknown'
    direction: 'up' | 'down' | 'flat' | 'unknown'
    leavingOverbought: boolean | null
    leavingOversold: boolean | null
    valueEstimateAllowed: false
  }
}

export interface ConsensusResult {
  signal: Signal
  direction: Direction
  /** Quality of the setup (0-100). NOT a win probability. */
  setupQuality: number
  /** Statistical probability only when a validated model produced it; otherwise null. */
  statisticalProbability: number | null
  confidenceLabel: string
  blocked: boolean
  blockReasons: string[]
  reasons: string[]
  conflicts: string[]
  agreementCount: number
  totalEvaluated: number
  supportScore: number
  opposeScore: number
  neutralScore: number
  entryWindow: string | null
  expirationSuggestion: string | null
  expirationBasis: string | null
}

export interface EngineStage {
  id: string
  label: string
  status: 'pending' | 'running' | 'done' | 'error' | 'skipped'
  detail?: string
}

export interface AnalysisResult {
  // Backward-compatible fields used by existing UI/history
  signal: Signal
  confidence: number
  trend: 'ALTA' | 'BAIXA' | 'LATERAL'
  support: string
  resistance: string
  riskReward: string
  breakout: boolean
  entryTime: string
  duration: string
  durationLabel: string
  recommendation: string
  summary: string
  summaryNote: string
  patterns: CandlePattern[]
  indicators: Indicator[]

  // New engine fields
  direction: Direction
  timeframe: Timeframe
  timeframeReason: string
  marketType: 'standard' | 'otc' | 'unknown'
  imageQuality: number
  imageQualityIssues: string[]
  extraction: {
    candlesDetected: number
    scale: 'pixel-normalized' | 'axis-estimated'
    chartAreaFound: boolean
    notes: string[]
  }
  visualRecognition: VisualIndicatorRecognition
  indicatorsSnapshot: IndicatorSnapshot
  specialists: SpecialistResult[]
  consensus: ConsensusResult
  stages: EngineStage[]
  generatedAt: string
  engineVersion: string
  isSimulated: false
}

export interface CandlePattern {
  name: string
  description: string
  detected: boolean
  confidence?: number
}

export interface Indicator {
  name: string
  signal: 'ALTA' | 'BAIXA' | 'NEUTRO'
  description: string
  value: string
}

export interface AnalysisRecord {
  id: string
  createdAt: string
  asset: string
  timeframe: Timeframe
  signal: Signal
  direction: Direction
  setupQuality: number
  statisticalProbability: number | null
  marketType: 'standard' | 'otc' | 'unknown'
  imageQuality: number
  candlesDetected: number
  specialistDirections: Record<string, Direction>
  reasons: string[]
  blockReasons: string[]
  outcome: 'pending' | 'win' | 'loss'
  profitLossValue: string
  notes: string
  imageUrl: string
}

export interface BacktestStats {
  total: number
  wins: number
  losses: number
  pending: number
  winRate: number | null
  calls: number
  puts: number
  waits: number
  avgSetupQuality: number | null
  expectancy: number | null
  drawdown: number | null
  byTimeframe: Record<string, { total: number; wins: number; losses: number; winRate: number | null }>
  bySignal: Record<string, { total: number; wins: number; losses: number; winRate: number | null }>
  note: string
}
