// dadosEstaticos.js — Catalogo real (instituicoes, cursos e notas do SiSU 2026)
// exportado do banco para o site publicado no GitHub Pages, onde nao existe API.

;(function () {
  const scriptAtual = document.currentScript
  const baseDados = new URL('../dados/', scriptAtual ? scriptAtual.src : document.baseURI).href

  const arquivosEmCache = {}
  const promessasEmAndamento = {}

  function carregarArquivo(nome) {
    if (arquivosEmCache[nome]) return Promise.resolve(arquivosEmCache[nome])
    if (promessasEmAndamento[nome]) return promessasEmAndamento[nome]

    promessasEmAndamento[nome] = fetch(baseDados + nome, { cache: 'no-cache' })
      .then(function (resposta) {
        if (!resposta.ok) throw new Error('Falha ao carregar ' + nome)
        return resposta.json()
      })
      .then(function (dados) {
        arquivosEmCache[nome] = dados
        return dados
      })
      .catch(function (erro) {
        delete promessasEmAndamento[nome]
        throw erro
      })

    return promessasEmAndamento[nome]
  }

  function minusculo(valor) {
    return String(valor == null ? '' : valor).toLocaleLowerCase('pt-BR')
  }

  function comecaCom(valor, termo) {
    return minusculo(valor).indexOf(termo) === 0
  }

  let promessaCatalogo = null

  function carregarCatalogo() {
    if (!promessaCatalogo) {
      promessaCatalogo = Promise.all([
        carregarArquivo('instituicoes.json'),
        carregarArquivo('cursos.json')
      ]).then(function (resultados) {
        const instituicoes = resultados[0].instituicoes || []
        const cursos = resultados[1].cursos || []
        const instituicoesPorId = new Map()
        const cursosPorId = new Map()

        for (const instituicao of instituicoes) {
          instituicoesPorId.set(String(instituicao.id), instituicao)
        }

        for (const curso of cursos) {
          const instituicao = instituicoesPorId.get(String(curso.instituicao_id)) || {}
          cursosPorId.set(String(curso.id), Object.assign({}, curso, {
            instituicao_nome: instituicao.nome || '',
            sigla: instituicao.sigla || '',
            categoria_administrativa: instituicao.categoria_administrativa || '',
            tipo_instituicao: instituicao.tipo_instituicao || '',
            estado: curso.uf || instituicao.estado || ''
          }))
        }

        return {
          instituicoes,
          cursos: Array.from(cursosPorId.values()),
          instituicoesPorId,
          cursosPorId
        }
      }).catch(function (erro) {
        promessaCatalogo = null
        throw erro
      })
    }
    return promessaCatalogo
  }

  let promessaNotas = null

  function carregarNotas() {
    if (!promessaNotas) {
      promessaNotas = carregarArquivo('notas.json').then(function (dados) {
        const notasPorCurso = new Map()
        const modalidades = dados.modalidades || []

        for (const cursoId of Object.keys(dados.porCurso || {})) {
          const notas = dados.porCurso[cursoId].map(function (item) {
            const modalidade = modalidades[item[0]] || ''
            return {
              curso_id: Number(cursoId),
              modalidade_acesso: modalidade,
              processo: modalidade,
              ano: item[2] || 2026,
              chamada: item[3] || 1,
              nota_corte: item[1],
              nota_minima: null,
              tipo_nota: dados.tipo_nota || 'nao_identificado',
              fonte_tipo: dados.fonte_tipo || 'oficial',
              fonte_url: dados.fonte_url || 'SiSU_2026'
            }
          })
          notasPorCurso.set(String(cursoId), notas)
        }

        return notasPorCurso
      }).catch(function (erro) {
        promessaNotas = null
        throw erro
      })
    }
    return promessaNotas
  }

  function paginar(lista, pagina, limite) {
    const inicio = (Math.max(1, pagina) - 1) * limite
    return lista.slice(inicio, inicio + limite)
  }

  function ordenarPorNome(lista) {
    return lista.slice().sort(function (a, b) {
      return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
    })
  }

  async function buscar(parametros) {
    const termo = minusculo(parametros.get('q') || '')
    const uf = String(parametros.get('estado') || parametros.get('uf') || '').toUpperCase()
    const categoria = minusculo(parametros.get('categoria') || '')
    const pagina = Math.max(1, parseInt(parametros.get('page'), 10) || 1)
    const limite = Math.min(100, Math.max(1, parseInt(parametros.get('limit'), 10) || 20))
    const catalogo = await carregarCatalogo()

    const instituicoes = catalogo.instituicoes.filter(function (instituicao) {
      if (uf && String(instituicao.estado || '').toUpperCase() !== uf) return false
      if (categoria && minusculo(instituicao.categoria_administrativa) !== categoria) return false
      if (!termo) return true
      return minusculo(instituicao.nome).includes(termo) || minusculo(instituicao.sigla).includes(termo)
    })

    const cursos = catalogo.cursos.filter(function (curso) {
      if (uf && String(curso.uf || '').toUpperCase() !== uf) return false
      if (categoria && minusculo(curso.categoria_administrativa) !== categoria) return false
      if (!termo) return true
      return minusculo(curso.nome).includes(termo) ||
        minusculo(curso.instituicao_nome).includes(termo) ||
        minusculo(curso.sigla).includes(termo)
    })

    const instituicoesOrdenadas = ordenarPorNome(instituicoes)
    const cursosOrdenados = ordenarPorNome(cursos)

    return {
      sucesso: true,
      mensagem: 'Busca realizada com os dados oficiais do SiSU 2026.',
      dados: {
        instituicoes: paginar(instituicoesOrdenadas, pagina, limite),
        cursos: paginar(cursosOrdenados, pagina, limite),
        paginacao: {
          page: pagina,
          limit: limite,
          total_instituicoes: instituicoesOrdenadas.length,
          total_cursos: cursosOrdenados.length
        }
      }
    }
  }

  async function sugestoes(termo, limite) {
    termo = String(termo || '').trim()
    if (termo.length < 2) return { sucesso: true, dados: [] }

    const alvo = minusculo(termo)
    const catalogo = await carregarCatalogo()

    const cursos = catalogo.cursos.filter(function (curso) {
      return minusculo(curso.nome).includes(alvo) ||
        minusculo(curso.instituicao_nome).includes(alvo) ||
        minusculo(curso.sigla).includes(alvo)
    }).sort(function (a, b) {
      const inicioA = comecaCom(a.nome, alvo) ? 0 : 1
      const inicioB = comecaCom(b.nome, alvo) ? 0 : 1
      if (inicioA !== inicioB) return inicioA - inicioB
      return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
    }).slice(0, limite)

    const instituicoes = catalogo.instituicoes.filter(function (instituicao) {
      return minusculo(instituicao.nome).includes(alvo) || minusculo(instituicao.sigla).includes(alvo)
    }).sort(function (a, b) {
      const inicioA = comecaCom(a.nome, alvo) ? 0 : 1
      const inicioB = comecaCom(b.nome, alvo) ? 0 : 1
      if (inicioA !== inicioB) return inicioA - inicioB
      return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
    }).slice(0, limite)

    const dados = []

    for (const curso of cursos) {
      dados.push({
        id: curso.id,
        texto: curso.nome,
        subtitulo: (curso.sigla || curso.instituicao_nome || '') + (curso.grau ? ' \u2022 ' + curso.grau : ''),
        tipo: 'curso'
      })
    }

    for (const instituicao of instituicoes) {
      dados.push({
        id: instituicao.id,
        texto: instituicao.nome,
        subtitulo: (instituicao.sigla ? instituicao.sigla + ' \u2022 ' : '') + (instituicao.estado || ''),
        tipo: 'instituicao'
      })
    }

    return { sucesso: true, dados: dados.slice(0, limite) }
  }

  async function detalharCurso(id) {
    const catalogo = await carregarCatalogo()
    const curso = catalogo.cursosPorId.get(String(id))
    if (!curso) return null

    const resultados = await Promise.all([
      carregarNotas(),
      carregarArquivo('custos.json'),
      carregarArquivo('auxilios.json'),
      carregarArquivo('mercado.json')
    ])

    const notas = resultados[0].get(String(id)) || []
    const custos = resultados[1]
    const auxilios = resultados[2]
    const mercado = resultados[3]

    const cidade = curso.cidade || curso.campus_cidade
    const custo = cidade ? custos[cidade] || null : null

    return {
      sucesso: true,
      mensagem: 'Curso detalhado com os dados do SiSU 2026.',
      dados: Object.assign({}, curso, {
        notas_corte: notas,
        custos: custo,
        auxilios_bolsas: auxilios[String(curso.instituicao_id)] || [],
        mercado_estagios: mercado[String(id)] || []
      })
    }
  }

  async function detalharInstituicao(id) {
    const catalogo = await carregarCatalogo()
    const instituicao = catalogo.instituicoesPorId.get(String(id))
    if (!instituicao) return null

    const resultados = await Promise.all([
      carregarNotas(),
      carregarArquivo('custos.json'),
      carregarArquivo('auxilios.json'),
      carregarArquivo('campi.json')
    ])

    const notasPorCurso = resultados[0]
    const custos = resultados[1]
    const auxilios = resultados[2]
    const campi = resultados[3]

    const cursos = catalogo.cursos.filter(function (curso) {
      return String(curso.instituicao_id) === String(id)
    })
    const campiInstituicao = campi[String(id)] || []
    const cidade = instituicao.cidade || (campiInstituicao[0] && campiInstituicao[0].cidade)
    const notas = []

    for (const curso of cursos) {
      const notasCurso = notasPorCurso.get(String(curso.id)) || []
      for (const nota of notasCurso) {
        notas.push(Object.assign({ curso_nome: curso.nome }, nota))
      }
    }

    return {
      sucesso: true,
      mensagem: 'Instituição detalhada com os dados do SiSU 2026.',
      dados: Object.assign({}, instituicao, {
        cursos,
        campi: campiInstituicao,
        auxilios: auxilios[String(id)] || [],
        custos: cidade ? custos[cidade] || null : null,
        notas_corte: notas
      })
    }
  }

  async function responderEstaticoReal(caminho) {
    try {
      const destino = new URL(caminho, 'http://localhost')
      const partes = destino.pathname.split('/').filter(Boolean)

      if (destino.pathname === '/busca') return await buscar(destino.searchParams)

      if (destino.pathname === '/sugestoes') {
        const termo = destino.searchParams.get('q') || ''
        const limite = Math.min(20, Math.max(1, parseInt(destino.searchParams.get('limite'), 10) || 8))
        return await sugestoes(termo, limite)
      }

      if (partes[0] === 'cursos' && partes[1]) return await detalharCurso(partes[1])

      if (partes[0] === 'instituicoes' && partes[1]) return await detalharInstituicao(partes[1])

      return null
    } catch (erro) {
      console.warn('[dadosEstaticos] ' + (erro && erro.message ? erro.message : erro))
      return null
    }
  }

  window.responderEstaticoReal = responderEstaticoReal

  // Garante o uso do catalogo real mesmo quando um service worker antigo
  // ainda entrega uma versao anterior de api.js do cache.
  const apiAnterior = window.api
  if (typeof apiAnterior === 'function' && !apiAnterior.usaDadosEstaticos) {
    const apiComDadosEstaticos = async function (metodo, caminho, corpo) {
      if (metodo === 'GET' && typeof usarDadosDemo === 'function' && await usarDadosDemo()) {
        const alternativa = await responderEstaticoReal(caminho)
        if (alternativa) {
          if (alternativa.sucesso === false) throw new Error(alternativa.mensagem || t('api.falha'))
          return alternativa
        }
      }
      return apiAnterior(metodo, caminho, corpo)
    }
    apiComDadosEstaticos.usaDadosEstaticos = true
    window.api = apiComDadosEstaticos
  }
})()
