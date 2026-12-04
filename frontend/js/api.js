const URL_API = window.INGRESSO_API_BASE || '/api'

let modoEstatico = null

function enderecoApi(caminho) {
  if (typeof window.ingressoApiUrl === 'function') return window.ingressoApiUrl(caminho)
  return URL_API + (String(caminho).charAt(0) === '/' ? caminho : '/' + caminho)
}

async function usarDadosDemo() {
  if (modoEstatico !== null) return modoEstatico
  if (URL_API !== '/api') {
    modoEstatico = false
    return modoEstatico
  }
  try {
    const resposta = await fetch(enderecoApi('/health'), { cache: 'no-store' })
    const dados = await resposta.json().catch(function () { return null })
    modoEstatico = !resposta.ok || !dados || dados.sucesso !== true
  } catch (erro) {
    modoEstatico = true
  }
  return modoEstatico
}

function instituicoesDemo() {
  if (typeof CURSOS_DEMO === 'undefined') return []
  const mapa = new Map()
  for (const curso of CURSOS_DEMO) {
    if (mapa.has(curso.sigla)) continue
    const categoria = /^(UF|IF)/.test(curso.sigla || '')
      ? 'federal'
      : curso.sigla === 'UNEMAT' ? 'estadual' : 'privada'
    mapa.set(curso.sigla, {
      id: 1000 + mapa.size,
      nome: curso.instituicao_nome,
      sigla: curso.sigla,
      cidade: curso.cidade,
      estado: curso.estado,
      uf: curso.estado,
      categoria_administrativa: categoria,
      categoria: categoria,
      tipo_instituicao: 'Instituição de ensino superior',
      fonte_dados: 'Demonstração'
    })
  }
  return Array.from(mapa.values())
}

function responderEstatico(caminho) {
  if (typeof CURSOS_DEMO === 'undefined') return null
  const destino = new URL(caminho, 'http://localhost')
  const partes = destino.pathname.split('/').filter(Boolean)

  if (destino.pathname === '/health') {
    return { sucesso: true, mensagem: 'Modo demonstração.' }
  }

  if (destino.pathname === '/telemetria') {
    return { sucesso: true }
  }

  if (destino.pathname === '/busca') {
    const q = (destino.searchParams.get('q') || '').toLocaleLowerCase('pt-BR')
    const uf = destino.searchParams.get('estado') || ''
    const categoria = destino.searchParams.get('categoria') || ''
    const pagina = Math.max(1, parseInt(destino.searchParams.get('page')) || 1)
    const limite = Math.min(100, Math.max(1, parseInt(destino.searchParams.get('limit')) || 20))
    const instituicoes = instituicoesDemo().filter(function (instituicao) {
      if (uf && instituicao.uf !== uf) return false
      if (categoria && instituicao.categoria !== categoria) return false
      if (!q) return true
      return [instituicao.nome, instituicao.sigla, instituicao.cidade]
        .some(function (valor) { return String(valor || '').toLocaleLowerCase('pt-BR').includes(q) })
    })
    const cursos = CURSOS_DEMO.filter(function (curso) {
      if (uf && curso.estado !== uf) return false
      if (categoria) {
        const instituicao = instituicoes.find(function (item) { return item.sigla === curso.sigla })
        if (!instituicao || instituicao.categoria !== categoria) return false
      }
      if (!q) return true
      return [curso.nome, curso.instituicao_nome, curso.sigla]
        .some(function (valor) { return String(valor || '').toLocaleLowerCase('pt-BR').includes(q) })
    })
    const inicio = (pagina - 1) * limite
    return {
      sucesso: true,
      mensagem: 'Busca realizada em dados de demonstração.',
      dados: {
        instituicoes: instituicoes.slice(inicio, inicio + limite),
        cursos: cursos.slice(inicio, inicio + limite),
        paginacao: {
          page: pagina,
          limit: limite,
          total_instituicoes: instituicoes.length,
          total_cursos: cursos.length
        }
      }
    }
  }

  if (destino.pathname === '/sugestoes') {
    const termo = (destino.searchParams.get('q') || '').toLocaleLowerCase('pt-BR')
    const limite = Math.min(20, Math.max(1, parseInt(destino.searchParams.get('limite')) || 8))
    if (!termo) return { sucesso: true, dados: [] }
    const cursos = CURSOS_DEMO
      .filter(function (curso) {
        return [curso.nome, curso.instituicao_nome, curso.sigla]
          .some(function (valor) { return String(valor || '').toLocaleLowerCase('pt-BR').includes(termo) })
      })
      .map(function (curso) {
        return { tipo: 'curso', id: curso.id, texto: curso.nome, subtitulo: curso.instituicao_nome + ' — ' + curso.cidade + '/' + curso.estado }
      })
    const instituicoes = instituicoesDemo()
      .filter(function (instituicao) {
        return [instituicao.nome, instituicao.sigla, instituicao.cidade]
          .some(function (valor) { return String(valor || '').toLocaleLowerCase('pt-BR').includes(termo) })
      })
      .map(function (instituicao) {
        return { tipo: 'instituicao', id: instituicao.id, texto: instituicao.nome, subtitulo: instituicao.cidade + '/' + instituicao.estado }
      })
    return { sucesso: true, dados: cursos.concat(instituicoes).slice(0, limite) }
  }

  if (partes[0] === 'cursos' && partes[1] && typeof detalheCursoDemo === 'function') {
    const curso = detalheCursoDemo(partes[1])
    if (!curso) return { sucesso: false, mensagem: t('api.cursoNaoEncontrado') }
    return { sucesso: true, mensagem: 'Curso demonstrado com sucesso.', dados: curso }
  }

  if (partes[0] === 'instituicoes' && partes[1]) {
    const instituicao = instituicoesDemo().find(function (item) { return String(item.id) === String(partes[1]) })
    if (!instituicao) return { sucesso: false, mensagem: t('api.instituicaoNaoEncontrada') }
    return {
      sucesso: true,
      mensagem: 'Instituição demonstrada com sucesso.',
      dados: Object.assign({}, instituicao, {
        cursos: CURSOS_DEMO.filter(function (curso) { return curso.sigla === instituicao.sigla }),
        campi: [],
        auxilios: [],
        custos: null,
        notas_corte: []
      })
    }
  }

  return null
}

async function api(metodo, caminho, corpo) {
  if (metodo === 'GET' && await usarDadosDemo()) {
    let alternativa = null
    if (typeof window.responderEstaticoReal === 'function') {
      alternativa = await window.responderEstaticoReal(caminho)
    }
    if (!alternativa) alternativa = responderEstatico(caminho)
    if (alternativa) {
      if (alternativa.sucesso === false) throw new Error(alternativa.mensagem || t('api.falha'))
      return alternativa
    }
  }

  let resposta
  try {
    const opcoes = {
      method: metodo,
      headers: {}
    }
    if (corpo) {
      opcoes.headers['Content-Type'] = 'application/json'
      opcoes.body = JSON.stringify(corpo)
    }
    resposta = await fetch(enderecoApi(caminho), opcoes)
  } catch {
    throw new Error(t('api.semConexao'))
  }

  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok || dados.sucesso === false) {
    const mensagem = dados.mensagem || t('api.falha')
    throw new Error(mensagem)
  }
  return dados
}
