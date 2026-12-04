import { useEffect, useState } from 'react'
import { TickerBar } from './components/TickerBar'
import { Header } from './components/Header'
import { WelcomeModal } from './components/WelcomeModal'
import { UploadView } from './components/UploadView'
import { AnalysisResultView } from './components/AnalysisResultView'
import { HistoryDrawer } from './components/HistoryDrawer'
import type { AnalysisResult, EngineStage, HistoryEntry } from './types'
import { fileToDataUrl } from './lib/analysis'
import { analyzeChartImage } from './lib/engine'
import { appendAuditRecord } from './lib/engine/backtest'
import {
  addHistoryEntry,
  clearHistory,
  deleteHistoryEntry,
  getWelcomeSeen,
  loadHistory,
  setWelcomeSeen,
  updateHistoryEntry,
} from './lib/history'

const INITIAL_STAGES: EngineStage[] = [
  { id: 'loading', label: 'ANALISANDO GRÁFICO', status: 'pending' },
  { id: 'visual', label: 'INTERPRETANDO CANDLES', status: 'pending' },
  { id: 'colors', label: 'RECONHECENDO INDICADORES (CORES)', status: 'pending' },
  { id: 'trend', label: 'ANALISANDO TENDÊNCIA', status: 'pending' },
  { id: 'indicators', label: 'CALCULANDO INDICADORES', status: 'pending' },
  { id: 'priceAction', label: 'VALIDANDO PRICE ACTION', status: 'pending' },
  { id: 'consensus', label: 'COMPARANDO INTELIGÊNCIAS', status: 'pending' },
  { id: 'ml', label: 'AVALIAÇÃO ESTATÍSTICA (ML)', status: 'pending' },
  { id: 'final', label: 'CONSENSO FINAL', status: 'pending' },
  { id: 'done', label: 'ANÁLISE CONCLUÍDA', status: 'pending' },
]

export default function App() {
  const [welcomeOpen, setWelcomeOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [savedCurrent, setSavedCurrent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stages, setStages] = useState<EngineStage[]>(INITIAL_STAGES)

  useEffect(() => {
    setHistoryEntries(loadHistory())
    setWelcomeOpen(!getWelcomeSeen())
  }, [])

  function closeWelcome() {
    setWelcomeSeen()
    setWelcomeOpen(false)
  }

  async function handleAnalyze(file: File) {
    setError(null)
    setIsAnalyzing(true)
    setSavedCurrent(false)
    setStages(INITIAL_STAGES)
    try {
      const dataUrl = await fileToDataUrl(file)
      setImageUrl(dataUrl)
      const result = await analyzeChartImage(dataUrl, (nextStages) => {
        setStages(nextStages)
      })
      setAnalysis(result)
    } catch (err) {
      console.error(err)
      setError('Não foi possível analisar a imagem. Verifique se o arquivo é um gráfico válido e tente novamente.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  function handleReset() {
    setAnalysis(null)
    setImageUrl(null)
    setSavedCurrent(false)
    setError(null)
    setStages(INITIAL_STAGES)
  }

  function handleSaved(entry: HistoryEntry) {
    const next = addHistoryEntry(entry)
    setHistoryEntries(next)
    setSavedCurrent(true)
    if (analysis) {
      try {
        appendAuditRecord(analysis, entry.asset)
      } catch (e) {
        console.warn('Falha ao registrar auditoria da análise:', e)
      }
    }
  }

  function handleDelete(id: string) {
    const next = deleteHistoryEntry(id)
    setHistoryEntries(next)
  }

  function handleClear() {
    const next = clearHistory()
    setHistoryEntries(next)
  }

  function handleUpdate(id: string, patch: Partial<Pick<HistoryEntry, 'outcome' | 'profitLossValue' | 'notes'>>) {
    const next = updateHistoryEntry(id, patch)
    setHistoryEntries(next)
  }

  return (
    <div className="min-h-screen bg-background">
      <TickerBar />

      <Header onOpenHistory={() => setHistoryOpen(true)} />

      <main className="max-w-lg mx-auto px-4 py-6 pb-10">
        {error && (
          <div className="mb-4 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {analysis && imageUrl ? (
          <AnalysisResultView
            result={analysis}
            imageUrl={imageUrl}
            onReset={handleReset}
            onSaved={handleSaved}
            alreadySaved={savedCurrent}
          />
        ) : (
          <UploadView onAnalyze={handleAnalyze} isAnalyzing={isAnalyzing} stages={stages} />
        )}
      </main>

      <WelcomeModal open={welcomeOpen} onClose={closeWelcome} />

      <HistoryDrawer
        open={historyOpen}
        entries={historyEntries}
        onClose={() => setHistoryOpen(false)}
        onDelete={handleDelete}
        onClear={handleClear}
        onUpdate={handleUpdate}
      />
    </div>
  )
}
