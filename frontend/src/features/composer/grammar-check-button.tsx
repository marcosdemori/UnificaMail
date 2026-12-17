import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { t } from '@/i18n'
import { Button } from '@/components/ui/button'

export type GrammarSuggestion = {
  original: string
  replacement: string
  reason: string
}

const LOCAL_GRAMMAR_RULES: { pattern: RegExp; replacement: string; reason: string }[] = [
  { pattern: /\b(a gente vamos)\b/gi, replacement: 'a gente vai', reason: 'Concordância verbal' },
  { pattern: /\b(fazem \d+ dias)\b/gi, replacement: 'faz dias', reason: 'Verbo fazer impessoal' },
  { pattern: /\b(mais grande)\b/gi, replacement: 'maior', reason: 'Comparativo irregular' },
  { pattern: /\b(menas)\b/gi, replacement: 'menos', reason: 'Advérbio invariável' },
  { pattern: /\b(recieve)\b/gi, replacement: 'receive', reason: 'Spelling' },
  { pattern: /\b(teh)\b/gi, replacement: 'the', reason: 'Spelling' },
  { pattern: /\b(seperate)\b/gi, replacement: 'separate', reason: 'Spelling' },
  { pattern: / {2,}/g, replacement: ' ', reason: 'Espaços duplicados' },
]

export function checkLocalGrammar(text: string): GrammarSuggestion[] {
  const suggestions: GrammarSuggestion[] = []
  for (const rule of LOCAL_GRAMMAR_RULES) {
    const matches = text.match(rule.pattern)
    if (!matches) continue
    for (const match of matches) {
      if (match !== rule.replacement) {
        suggestions.push({
          original: match,
          replacement: rule.replacement,
          reason: rule.reason,
        })
      }
    }
  }
  return suggestions
}

export function GrammarCheckButton({
  getText,
  onApplyText,
}: {
  getText: () => string
  onApplyText: (nextText: string) => void
}) {
  useTranslation()
  const [suggestions, setSuggestions] = useState<GrammarSuggestion[] | null>(null)

  const runCheck = () => {
    setSuggestions(checkLocalGrammar(getText()))
  }

  const applyAll = () => {
    if (!suggestions || suggestions.length === 0) return
    let updated = getText()
    for (const item of suggestions) {
      updated = updated.replace(item.original, item.replacement)
    }
    onApplyText(updated)
    setSuggestions([])
  }

  return (
    <div className="inline-flex items-center gap-1.5">
      <Button type="button" size="xs" variant="outline" onClick={runCheck}>
        {t('mail:grammarCheckButton')}
      </Button>
      {suggestions !== null && (
        suggestions.length === 0 ? (
          <span className="text-xs text-muted-foreground">{t('mail:grammarCheckOk')}</span>
        ) : (
          <Button type="button" size="xs" variant="secondary" onClick={applyAll}>
            {t('mail:grammarCheckApply', { count: suggestions.length })}
          </Button>
        )
      )}
    </div>
  )
}
