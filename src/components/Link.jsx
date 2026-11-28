// Link interno acessível (funciona com teclado e abre em nova aba com o botão do meio)
export default function Link({ to, go, children }) {
  return (
    <a href={'#' + to} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; e.preventDefault(); go(to) }}>
      {children}
    </a>
  )
}
