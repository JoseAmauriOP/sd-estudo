export default function Rubric({ items, hits, partial = [], onToggle, readOnly }) {
  return (
    <ul className="rubric">
      {items.map((item, i) => {
        const on = hits.includes(i)
        const part = partial.includes(i)
        return (
          <li key={i} className={on ? 'hit' : part ? 'partial' : ''}>
            <label>
              <input
                type="checkbox"
                checked={on}
                disabled={readOnly}
                onChange={() => onToggle && onToggle(i)}
              />
              <span>{item}</span>
              {part && !on && <em className="tag">parcial (IA)</em>}
            </label>
          </li>
        )
      })}
    </ul>
  )
}
