/**
 * Local technical indicator calculations (pure JS/TS, no dependencies).
 *
 * The API shape is intentionally simple and compatible with common ta.js usage.
 * Reference project (MIT): https://github.com/Bitvested/ta.js
 * This module is an independent implementation for transparency/auditability.
 */

import { avg, stdDev, sum } from './utils'

export function sma(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null)
  if (period <= 0) return out
  for (let i = period - 1; i < values.length; i++) {
    const slice = values.slice(i - period + 1, i + 1)
    out[i] = avg(slice)
  }
  return out
}

export function ema(values: number[], period: number): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null)
  if (period <= 0 || values.length < period) return out
  const k = 2 / (period + 1)
  let prev = avg(values.slice(0, period))
  out[period - 1] = prev
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k)
    out[i] = prev
  }
  return out
}

export function rsi(values: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = Array(values.length).fill(null)
  if (values.length < period + 1 || period <= 0) return out

  let gain = 0
  let loss = 0
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1]
    if (diff >= 0) gain += diff
    else loss -= diff
  }
  let avgGain = gain / period
  let avgLoss = loss / period
  out[period] = calcRsi(avgGain, avgLoss)

  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1]
    const g = diff > 0 ? diff : 0
    const l = diff < 0 ? -diff : 0
    avgGain = (avgGain * (period - 1) + g) / period
    avgLoss = (avgLoss * (period - 1) + l) / period
    out[i] = calcRsi(avgGain, avgLoss)
  }
  return out
}

function calcRsi(avgGain: number, avgLoss: number): number {
  if (avgLoss === 0 && avgGain === 0) return 50
  if (avgLoss === 0) return 100
  const rs = avgGain / avgLoss
  return 100 - 100 / (1 + rs)
}

export interface BollingerValue {
  upper: number
  middle: number
  lower: number
  bandwidth: number
  percentB: number
  stdDev: number
}

export function bollingerBands(values: number[], period = 20, mult = 2): Array<BollingerValue | null> {
  const out: Array<BollingerValue | null> = Array(values.length).fill(null)
  if (period <= 0 || values.length < period) return out
  for (let i = period - 1; i < values.length; i++) {
    const slice = values.slice(i - period + 1, i + 1)
    const middle = avg(slice)
    const sd = stdDev(slice)
    const upper = middle + mult * sd
    const lower = middle - mult * sd
    const bandwidth = middle === 0 ? 0 : ((upper - lower) / middle) * 100
    const denom = upper - lower
    const percentB = denom === 0 ? 0.5 : (values[i] - lower) / denom
    out[i] = { upper, middle, lower, bandwidth, percentB, stdDev: sd }
  }
  return out
}

export function trueRange(highs: number[], lows: number[], closes: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < highs.length; i++) {
    if (i === 0) {
      out.push(highs[i] - lows[i])
      continue
    }
    const hl = highs[i] - lows[i]
    const hc = Math.abs(highs[i] - closes[i - 1])
    const lc = Math.abs(lows[i] - closes[i - 1])
    out.push(Math.max(hl, hc, lc))
  }
  return out
}

export function atr(highs: number[], lows: number[], closes: number[], period = 14): Array<number | null> {
  const tr = trueRange(highs, lows, closes)
  const out: Array<number | null> = Array(tr.length).fill(null)
  if (tr.length < period) return out
  let prev = avg(tr.slice(0, period))
  out[period - 1] = prev
  for (let i = period; i < tr.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period
    out[i] = prev
  }
  return out
}

export function adx(highs: number[], lows: number[], closes: number[], period = 14): Array<number | null> {
  const len = highs.length
  const out: Array<number | null> = Array(len).fill(null)
  if (len < period * 2) return out

  const plusDM: number[] = [0]
  const minusDM: number[] = [0]
  for (let i = 1; i < len; i++) {
    const upMove = highs[i] - highs[i - 1]
    const downMove = lows[i - 1] - lows[i]
    plusDM.push(upMove > downMove && upMove > 0 ? upMove : 0)
    minusDM.push(downMove > upMove && downMove > 0 ? downMove : 0)
  }

  const tr = trueRange(highs, lows, closes)
  let trSmooth = sum(tr.slice(1, period + 1))
  let plusSmooth = sum(plusDM.slice(1, period + 1))
  let minusSmooth = sum(minusDM.slice(1, period + 1))
  const dxValues: number[] = []

  for (let i = period + 1; i < len; i++) {
    trSmooth = trSmooth - trSmooth / period + tr[i]
    plusSmooth = plusSmooth - plusSmooth / period + plusDM[i]
    minusSmooth = minusSmooth - minusSmooth / period + minusDM[i]
    const plusDI = trSmooth === 0 ? 0 : (100 * plusSmooth) / trSmooth
    const minusDI = trSmooth === 0 ? 0 : (100 * minusSmooth) / trSmooth
    const denom = plusDI + minusDI
    const dx = denom === 0 ? 0 : (100 * Math.abs(plusDI - minusDI)) / denom
    dxValues.push(dx)
    if (dxValues.length >= period) {
      const slice = dxValues.slice(-period)
      out[i] = avg(slice)
    }
  }
  return out
}

export function slope(values: Array<number | null>, lookback = 3): number | null {
  const valid: { x: number; y: number }[] = []
  for (let i = Math.max(0, values.length - lookback); i < values.length; i++) {
    const v = values[i]
    if (v !== null && Number.isFinite(v)) valid.push({ x: i, y: v })
  }
  if (valid.length < 2) return null
  const n = valid.length
  const meanX = avg(valid.map((p) => p.x))
  const meanY = avg(valid.map((p) => p.y))
  let num = 0
  let den = 0
  for (const p of valid) {
    num += (p.x - meanX) * (p.y - meanY)
    den += (p.x - meanX) ** 2
  }
  if (den === 0) return 0
  return num / den
}

export function lastValue(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i]
    if (v !== null && Number.isFinite(v)) return v
  }
  return null
}

export function prevValue(values: Array<number | null>, lookback = 1): number | null {
  let seen = 0
  for (let i = values.length - 1; i >= 0; i--) {
    const v = values[i]
    if (v !== null && Number.isFinite(v)) {
      if (seen === lookback) return v
      seen++
    }
  }
  return null
}

export function highest(values: number[], period: number): number | null {
  if (values.length < period) return null
  return Math.max(...values.slice(-period))
}

export function lowest(values: number[], period: number): number | null {
  if (values.length < period) return null
  return Math.min(...values.slice(-period))
}

export function linearRegressionSlope(values: number[], period: number): number | null {
  if (values.length < period || period < 2) return null
  const slice = values.slice(-period)
  const n = slice.length
  const meanX = (n - 1) / 2
  const meanY = avg(slice)
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    num += (i - meanX) * (slice[i] - meanY)
    den += (i - meanX) ** 2
  }
  if (den === 0) return 0
  return num / den
}
