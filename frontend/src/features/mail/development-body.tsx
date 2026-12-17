import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { TranslationComparisonStyle } from '@/generated/accounts'
import { bodyAutoSizeEnabled } from '@/lib/host'
import { FALLBACK_AUTO_HEIGHT, registerBodyHeightListener } from './body-height'

// Synthetic browser-only preview. This module is eliminated from production
// and is never a fallback for desktop mail or protocol failures.
const STYLE = 'body{font:16px/1.8 sans-serif;color:#222;margin:0}main{padding:24px}aside{padding:16px;background:#f3f4f6}p{margin:0 0 12px}h1{margin-top:0}'
const ORIGINAL = {
  title: 'Andamento do projeto',
  lead: 'Esta é uma mensagem sintética usada no desenvolvimento da interface.',
  aside: 'A ata da reunião e os próximos passos serão atualizados esta semana.',
  paragraph: (n: number) => `Parágrafo ${n}: texto sintético para alongar a página e conferir se a posição de rolagem é mantida.`,
}
const TRANSLATED = {
  title: 'Project progress',
  lead: 'This is a synthetic message used for interface development.',
  aside: 'Meeting notes and next steps will be updated this week.',
  paragraph: (n: number) => `Paragraph ${n}: synthetic filler text that makes the page tall enough to check that the scroll position is kept.`,
}

const DEV_MEASURE_SCRIPT = `<script>(function(){function report(){var r=document.body&&document.body.firstElementChild;if(!r)return;var h=Math.ceil(Math.max(r.getBoundingClientRect().height,r.scrollHeight));window.parent.postMessage({type:'unificamail:body-height',height:h,clamped:false},'*');}function focus(){window.parent.postMessage({type:'unificamail:body-focus'},'*');}function onNavDown(ev){try{if(ev.button===3||ev.button===4)ev.preventDefault();}catch(_){}}function onNavUp(ev){try{if(ev.button===3||ev.button===4){ev.preventDefault();window.parent.postMessage({type:'unificamail:body-navigate',direction:ev.button===3?'back':'forward'},'*');}}catch(_){}}function onKey(ev){try{if(ev.defaultPrevented||ev.isComposing||ev.keyCode===229)return;var t=ev.target;var el=t&&(t.nodeType===1?t:t.parentElement);if(el&&el.closest('input,textarea,select,[contenteditable]:not([contenteditable=false])'))return;var k=typeof ev.key==='string'?ev.key:'';var rep=Boolean(ev.repeat);if(!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey&&(k==='BrowserBack'||k==='BrowserForward')){ev.preventDefault();if(!rep)window.parent.postMessage({type:'unificamail:body-navigate',direction:k==='BrowserBack'?'back':'forward'},'*');return;}if(!ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&ev.altKey&&(k==='ArrowLeft'||k==='ArrowRight')){ev.preventDefault();if(!rep)window.parent.postMessage({type:'unificamail:body-key',key:k,shiftKey:false,altKey:true,metaKey:false,ctrlKey:false},'*');return;}if(ev.metaKey&&!ev.ctrlKey&&!ev.shiftKey&&!ev.altKey&&(k==='['||k===']')){ev.preventDefault();if(!rep)window.parent.postMessage({type:'unificamail:body-key',key:k,shiftKey:false,altKey:false,metaKey:true,ctrlKey:false},'*');return;}if(ev.metaKey||ev.ctrlKey||ev.altKey)return;var s=window.getSelection&&window.getSelection();if(s&&String(s).length>0)return;if(k==='Escape'&&!ev.shiftKey){if(!rep)window.parent.postMessage({type:'unificamail:body-key',key:'Escape',shiftKey:false,altKey:false,metaKey:false,ctrlKey:false},'*');return;}var lk=k.length===1?k.toLowerCase():k;var ok=(!ev.shiftKey&&(lk==='j'||lk==='k'||lk==='o'||lk==='e'||lk==='b'||lk==='l'||lk==='v'||lk==='s'||lk==='u'||lk==='r'||lk==='a'||lk==='f'||k==='Delete'||k==='Backspace'))||k==='/'||k==='?'||k==='#';if(ok){ev.preventDefault();if(!rep||lk==='j'||lk==='k')window.parent.postMessage({type:'unificamail:body-key',key:k,shiftKey:Boolean(ev.shiftKey),altKey:false,metaKey:false,ctrlKey:false},'*');}}catch(_){}}document.addEventListener('pointerdown',focus,true);document.addEventListener('mousedown',onNavDown,true);document.addEventListener('auxclick',onNavDown,true);document.addEventListener('mouseup',onNavUp,true);document.addEventListener('keydown',onKey,true);window.addEventListener('focus',focus);window.addEventListener('load',report);if(typeof ResizeObserver==='function'){document.addEventListener('DOMContentLoaded',function(){var r=document.body&&document.body.firstElementChild;if(r)new ResizeObserver(report).observe(r);report();});}})();</script>`

const BILINGUAL_STYLE = '.unificamail-tr{display:block;margin-top:4px}.unificamail-tr--quote{border-left:2px solid rgba(37,99,235,0.55);padding-left:8px}.unificamail-tr--dashed{text-decoration-line:underline;text-decoration-style:dashed;text-decoration-thickness:1px;text-underline-offset:4px;text-decoration-color:rgba(37,99,235,0.45)}.unificamail-tr--tint{background:rgba(37,99,235,0.07);border-radius:4px;padding:3px 8px}.unificamail-tr--plain{opacity:0.86}'

function sampleDocument(translated: boolean, autoHeight: boolean, bilingualStyle?: TranslationComparisonStyle) {
  const text = translated ? TRANSLATED : ORIGINAL
  const count = autoHeight ? 6 : 24
  const body = bilingualStyle
    ? `<h1>${ORIGINAL.title}<span class="unificamail-tr unificamail-tr--${bilingualStyle}">${TRANSLATED.title}</span></h1>`
      + `<p>${ORIGINAL.lead}<span class="unificamail-tr unificamail-tr--${bilingualStyle}">${TRANSLATED.lead}</span></p>`
      + `<aside>${ORIGINAL.aside}<span class="unificamail-tr unificamail-tr--${bilingualStyle}">${TRANSLATED.aside}</span></aside>`
      + Array.from({ length: count }, (_, index) => `<p>${ORIGINAL.paragraph(index + 1)}<span class="unificamail-tr unificamail-tr--${bilingualStyle}">${TRANSLATED.paragraph(index + 1)}</span></p>`).join('')
    : `<h1>${text.title}</h1><p>${text.lead}</p><aside>${text.aside}</aside>`
      + Array.from({ length: count }, (_, index) => `<p>${text.paragraph(index + 1)}</p>`).join('')
  const csp = autoHeight
    ? "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'"
    : "default-src 'none'; style-src 'unsafe-inline'"
  return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="${csp}"><meta charset="utf-8"><style>${STYLE}${BILINGUAL_STYLE}${autoHeight ? 'html,body{overflow:hidden}' : ''}</style>${autoHeight ? DEV_MEASURE_SCRIPT : ''}</head><body><main>${body}</main></body></html>`
}

export default function DevelopmentBody({ translated = false, bilingualStyle, autoHeight = false, onHeightChange, onFocus }: {
  translated?: boolean
  bilingualStyle?: TranslationComparisonStyle
  autoHeight?: boolean
  onHeightChange?: (height: number) => void
  onFocus?: () => void
}) {
  const effectiveAutoHeight = autoHeight && bodyAutoSizeEnabled()
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const [height, setHeight] = useState(FALLBACK_AUTO_HEIGHT)
  const notify = useEffectEvent((value: number) => { onHeightChange?.(value) })
  const notifyFocus = useEffectEvent(() => { onFocus?.() })
  useEffect(() => {
    if (!effectiveAutoHeight) return
    const source = iframeRef.current?.contentWindow
    if (!source) return
    return registerBodyHeightListener(source, {
      onHeight: ({ height: next }) => {
        setHeight(next)
        notify(next)
      },
      onFocus: () => { notifyFocus() },
    })
  }, [effectiveAutoHeight])

  return <div className={autoHeight ? 'flex flex-col gap-2' : 'flex min-h-0 flex-1 flex-col gap-2'}>
    <p className="text-xs text-muted-foreground">Prévia de desenvolvimento · amostra HTML sintética{translated ? ' (traduzida)' : ''}</p>
    <iframe
      ref={iframeRef}
      title={translated ? 'Corpo HTML de prévia de desenvolvimento (traduzido)' : 'Corpo HTML de prévia de desenvolvimento'}
      sandbox={effectiveAutoHeight ? 'allow-scripts' : ''}
      referrerPolicy="no-referrer"
      scrolling={effectiveAutoHeight ? 'no' : undefined}
      style={effectiveAutoHeight ? { height: `${height}px` } : undefined}
      className={effectiveAutoHeight ? 'block w-full border-0 bg-white' : autoHeight ? 'block h-[min(65vh,520px)] w-full border-0 bg-white' : 'min-h-0 w-full flex-1 border-0 bg-white'}
      srcDoc={sampleDocument(translated, effectiveAutoHeight, bilingualStyle)}
    />
  </div>
}
