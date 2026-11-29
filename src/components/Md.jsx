// Markdown mínimo do conteúdo da aba Aprender: parágrafos, **negrito**, *itálico*, `código`,
// listas com "- " ou "1. " e blocos ```. Todo texto é escapado antes de virar HTML.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// Negrito/itálico só fora de `código` (código C tem muito *)
export const inline = s => String(s).split('`').map((part, i) => i % 2 ? `<code>${esc(part)}</code>`
  : esc(part).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\w)/g, '$1<i>$2</i>')).join('')

const LIST = /^\s*(- |\d+\. )/
export function md(text) {
  const out = []
  String(text || '').split(/```/).forEach((b, i) => {
    if (i % 2) { out.push(`<pre><code>${esc(b.replace(/^\w*\n/, '').replace(/\n$/, ''))}</code></pre>`); return }
    for (const para of b.split(/\n\s*\n/)) {
      const lines = para.split('\n').filter(l => l.trim())
      if (!lines.length) continue
      const first = lines.findIndex(l => LIST.test(l))
      if (first > 0) out.push(`<p>${lines.slice(0, first).map(inline).join('<br>')}</p>`)
      if (first < 0) { out.push(`<p>${lines.map(inline).join('<br>')}</p>`); continue }
      const tag = /^\s*\d+\./.test(lines[first]) ? 'ol' : 'ul'
      out.push(`<${tag}>${lines.slice(first).map(l => `<li>${inline(l.replace(LIST, ''))}</li>`).join('')}</${tag}>`)
    }
  })
  return out.join('')
}

export default function Md({ text, as: Tag = 'div', className = 'md' }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: md(text) }} />
}

export const Inline = ({ text }) => <span dangerouslySetInnerHTML={{ __html: inline(text) }} />
