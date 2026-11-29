import Link from '../components/Link'
import { MIN_PUBLICO } from '../lib/privacy'
import { CONTRIBUTING_URL, ISSUES_URL, REPO_URL } from '../lib/config'

// Aba "Como usar": explica o sistema e o porquê de cada etapa
export default function Guide({ go }) {
  return (
    <div className="guia">
      <div className="card destaque">
        <h2>Como usar o SD Estudo</h2>
        <p>A prova de SD é toda de questão aberta: não basta reconhecer a resposta, tu precisa <b>escrever</b> explicando o mecanismo e os trade-offs. Por isso aqui tu treina escrevendo, confere com o que o professor espera e revisa no tempo certo, sozinho ou com a galera.</p>
      </div>

      <div className="card">
        <h3>O ciclo de cada questão</h3>
        <div className="passo"><span className="passo-num">1</span><div><b>Responder de cabeça.</b> Escreve sem olhar nada, como na prova. Tentar lembrar é o que fixa o conteúdo; reler o slide dá a sensação de que sabe, mas não treina a escrita.</div></div>
        <div className="passo"><span className="passo-num">2</span><div><b>Conferir.</b> Tu marca na lista o que tua resposta explicou certinho. Cada item é um ponto que não pode faltar. Depois vê a resposta-modelo. Com chave de IA, ela corrige por ti (e tu pode ajustar).</div></div>
        <div className="passo"><span className="passo-num">3</span><div><b>Pensar mais um pouco.</b> Vem uma pergunta do tipo “por quê?” ou “e se…?”. É ela que te prepara pras perguntas de trade-off do professor.</div></div>
        <div className="passo"><span className="passo-num">4</span><div><b>Avaliar.</b> Errei volta amanhã, parcial em 2 dias, acertei em 4 dias. Nada fica agendado depois de 06/12, véspera da prova.</div></div>
      </div>

      <div className="card">
        <h3>Um roteiro pra cada dia até a prova</h3>
        <ol>
          <li>Faz primeiro as <b>revisões de hoje</b> (aba <Link to='praticar' go={go}>Praticar</Link>).</li>
          <li>Segue o próximo bloco do roteiro na aba <Link to='aprender' go={go}>Aprender</Link>: explicação, exemplo e checagem, sem cronômetro.</li>
          <li>Faz uma <b>sessão de 5 questões novas</b>, de preferência misturando tópicos.</li>
          <li>Corrige o que a galera respondeu em <Link to='grupo' go={go}>Grupo → Corrigir colegas</Link>.</li>
          <li>Na véspera, façam juntos um <b>simulado</b> do semestre todo.</li>
        </ol>
        <p className="muted small">Melhor 40 minutos todo dia do que 5 horas na véspera: espaçar o estudo faz lembrar por mais tempo.</p>
      </div>

      <div className="card">
        <h3>Solo ou grupo?</h3>
        <ul>
          <li><b>👤 Solo:</b> tuas respostas ficam só pra ti. Bom pra treinar sem pressão.</li>
          <li><b>👥 Grupo:</b> tuas respostas vão pra correção dos colegas. Eles só veem depois de responder a mesma questão, pra ninguém copiar nem se influenciar.</li>
        </ul>
        <p className="muted small">Tu escolhe o modo no topo da aba Praticar e pode trocar quando quiser.</p>
      </div>

      <div className="card">
        <h3>O que tem na aba Grupo</h3>
        <ul>
          <li><b>Corrigir colegas:</b> tu corrige a resposta de alguém marcando os pontos e deixando um comentário. Corrigir os outros te ensina a enxergar o que o professor procura.</li>
          <li><b>Onde a galera erra:</b> lista os pontos que mais faltam nas respostas do grupo, sem nome de ninguém. Serve pra escolher o assunto do próximo estudo juntos.</li>
          <li><b>Explicar pra galera:</b> tu explica um tópico com tuas palavras e os colegas fazem perguntas. Explicar mostra rapidinho onde tu ainda não entendeu.</li>
          <li><b>Simulado:</b> alguém cria, todo mundo faz no mesmo horário, sem consulta, e depois cada um se corrige.</li>
        </ul>
      </div>

      <div className="card">
        <h3>Privacidade</h3>
        <ul>
          <li>Na tabela “Quem pode ajudar em quê”, o desempenho de um colega só aparece se for de <b>{MIN_PUBLICO}% ou mais</b>. Os teus números completos só tu vê.</li>
          <li>Respostas no modo solo nunca aparecem pra ninguém.</li>
          <li>A chave de IA fica só no teu navegador e nunca vai pro banco do grupo.</li>
          <li>Tu entra com nome + código do grupo + <b>PIN</b>. O PIN fica guardado criptografado e, depois de 5 tentativas erradas, a conta trava por 15 minutos.</li>
          <li>Ninguém (nem quem tem o link do banco) consegue ler tuas respostas solo, tuas notas abaixo de 60% ou entrar na tua conta: o banco só responde a quem está logado e confere cada pedido.</li>
        </ul>
      </div>

      <div className="card faq">
        <h3>Dúvidas comuns</h3>
        <details><summary>Troquei de celular ou de navegador. Perdi tudo?</summary><p>Não. Entra com o mesmo nome, código de grupo e PIN que teu progresso volta.</p></details>
        <details><summary>Esqueci meu PIN.</summary><p>Fala com quem administra o grupo: ele libera tua conta pra tu cadastrar um PIN novo, sem perder o progresso. Se lembra do PIN e só quer trocar, vai em <Link to='config' go={go}>Ajustes</Link>.</p></details>
        <details><summary>O que quer dizer a etiqueta “livro” numa questão?</summary><p>O assunto está no cronograma da disciplina, mas não nos slides que temos. A resposta-modelo foi feita a partir do Coulouris e do Tanenbaum, os livros da bibliografia.</p></details>
        <details><summary>Me avaliei errado numa questão. E agora?</summary><p>Sem problema: ela volta no dia agendado e tu se avalia de novo. Vale a avaliação mais recente.</p></details>
        <details><summary>A IA deu erro de limite.</summary><p>No plano gratuito há limite de uso por minuto e por dia. Espera um pouco e tenta de novo. Tudo funciona sem IA também.</p></details>
        <details><summary>Quero começar do zero.</summary><p>Em <Link to='config' go={go}>Ajustes → Começar do zero</Link> tu apaga tuas respostas, revisões e o progresso da aba Aprender. Não dá pra desfazer.</p></details>
      </div>

      <div className="card destaque">
        <h3>Achou um erro ou quer ajudar?</h3>
        <p>O SD Estudo é da turma e o código é aberto. Uma resposta-modelo errada atrapalha todo mundo, então se tu achar uma, avisa!</p>
        <ul>
          <li><a href={ISSUES_URL} target="_blank" rel="noreferrer">Reportar um problema ou erro numa questão</a> (tem formulário pronto, não precisa programar)</li>
          <li><a href={CONTRIBUTING_URL} target="_blank" rel="noreferrer">Guia pra contribuir</a> com questões novas ou com o código</li>
          <li><a href={REPO_URL} target="_blank" rel="noreferrer">Repositório no GitHub</a></li>
        </ul>
      </div>

      <div className="row">
        <button className="primary" onClick={() => go('praticar')}>Bora treinar</button>
        <button className="secondary" onClick={() => go('estudar')}>Primeiro quero estudar</button>
      </div>
    </div>
  )
}
