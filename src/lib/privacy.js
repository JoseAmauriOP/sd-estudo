// Regras de exposição do desempenho no grupo
export const MIN_PUBLICO = 60

// Valor que pode ser mostrado na tabela "Quem pode ajudar em quê":
// a própria pessoa vê tudo; colegas só aparecem a partir de MIN_PUBLICO.
export function visibleScore(real, isMine) {
  if (real == null) return null
  if (isMine) return real
  return real >= MIN_PUBLICO ? real : null
}
