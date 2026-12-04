// gerarDadosEstaticos.js — Exporta o catalogo e as notas de corte do SiSU
// para JSON estatico consumido pelo site publicado no GitHub Pages.

const fs = require('fs')
const path = require('path')
const Database = require('better-sqlite3')

const caminhoBanco = process.env.INGRESSO_DB
  ? path.resolve(process.env.INGRESSO_DB)
  : path.resolve(__dirname, '../../db/ingresso.db')

const pastaSaida = path.resolve(__dirname, '../../../frontend/dados')

if (!fs.existsSync(caminhoBanco)) {
  console.error('Banco nao encontrado em: ' + caminhoBanco)
  process.exit(1)
}

fs.mkdirSync(pastaSaida, { recursive: true })

const banco = new Database(caminhoBanco, { readonly: true, fileMustExist: true })

function compacto(objeto) {
  const saida = {}
  for (const chave of Object.keys(objeto)) {
    const valor = objeto[chave]
    if (valor !== null && valor !== undefined && valor !== '') saida[chave] = valor
  }
  return saida
}

function salvar(nome, conteudo) {
  const destino = path.join(pastaSaida, nome)
  const texto = JSON.stringify(conteudo)
  fs.writeFileSync(destino, texto, 'utf8')
  const kb = (Buffer.byteLength(texto) / 1024).toFixed(1)
  console.log(nome + ': ' + kb + ' KB')
}

function gerarInstituicoes() {
  const linhas = banco.prepare(`
    SELECT id, nome, sigla, cidade, estado, site,
           categoria_administrativa, tipo_instituicao, organizacao_academica, situacao
    FROM instituicoes
    WHERE ativo = 1
    ORDER BY nome
  `).all()

  salvar('instituicoes.json', { instituicoes: linhas.map(compacto) })
  return linhas.length
}

function gerarCursos() {
  const linhas = banco.prepare(`
    SELECT c.id, c.instituicao_id, c.campus_id, c.nome, c.grau, c.modalidade,
           c.turno, c.duracao_semestres, c.cidade, c.uf,
           ca.nome AS campus_nome,
           (SELECT me.demanda FROM mercado_estagios me
             WHERE me.curso_id = c.id ORDER BY me.regiao LIMIT 1) AS demanda
    FROM cursos c
    JOIN instituicoes i ON c.instituicao_id = i.id
    LEFT JOIN campi ca ON c.campus_id = ca.id
    WHERE c.ativo = 1 AND i.ativo = 1
    ORDER BY c.nome
  `).all()

  salvar('cursos.json', { cursos: linhas.map(compacto) })
  return linhas.length
}

function gerarNotas() {
  const linhas = banco.prepare(`
    SELECT curso_id, modalidade_acesso, ano, chamada, nota_corte, nota_minima,
           tipo_nota, fonte_tipo, fonte_url
    FROM notas_corte
    WHERE nota_corte IS NOT NULL AND nota_corte > 0
    ORDER BY curso_id, modalidade_acesso, chamada
  `).all()

  const modalidades = []
  const indiceModalidade = new Map()
  const porCurso = {}

  for (const linha of linhas) {
    if (!indiceModalidade.has(linha.modalidade_acesso)) {
      indiceModalidade.set(linha.modalidade_acesso, modalidades.length)
      modalidades.push(linha.modalidade_acesso)
    }
    const id = String(linha.curso_id)
    if (!porCurso[id]) porCurso[id] = []
    porCurso[id].push([
      indiceModalidade.get(linha.modalidade_acesso),
      linha.nota_corte,
      linha.ano,
      linha.chamada
    ])
  }

  const primeira = linhas[0] || {}
  salvar('notas.json', {
    fonte_url: primeira.fonte_url || 'SiSU_2026',
    fonte_tipo: primeira.fonte_tipo || 'oficial',
    tipo_nota: primeira.tipo_nota || 'nao_identificado',
    modalidades,
    porCurso
  })
  return linhas.length
}

function gerarCustos() {
  const linhas = banco.prepare(`
    SELECT cidade, estado, uf, moradia, alimentacao, transporte, outros,
           custo_total, mes_referencia, tipo_fonte
    FROM custos_cidade
    ORDER BY cidade, mes_referencia DESC
  `).all()

  const porCidade = {}
  for (const linha of linhas) {
    if (porCidade[linha.cidade]) continue
    porCidade[linha.cidade] = compacto({
      cidade: linha.cidade,
      estado: linha.estado,
      uf: linha.uf,
      moradia: linha.moradia,
      alimentacao: linha.alimentacao,
      transporte: linha.transporte,
      outros: linha.outros,
      custo_total: linha.custo_total,
      mes_referencia: linha.mes_referencia,
      tipo_fonte: linha.tipo_fonte
    })
  }

  salvar('custos.json', porCidade)
  return Object.keys(porCidade).length
}

function agrupar(linhas, chave, transformar) {
  const grupos = {}
  for (const linha of linhas) {
    const id = String(linha[chave])
    if (!grupos[id]) grupos[id] = []
    grupos[id].push(transformar(linha))
  }
  return grupos
}

function gerarAuxilios() {
  const linhas = banco.prepare(`
    SELECT instituicao_id, nome, tipo, descricao, publico_alvo, valor,
           requisitos, periodicidade, url, coletado_em, fonte_tipo
    FROM auxilios_bolsas
    ORDER BY instituicao_id, nome
  `).all()

  const porInstituicao = agrupar(linhas, 'instituicao_id', compacto)
  salvar('auxilios.json', porInstituicao)
  return linhas.length
}

function gerarCampi() {
  const linhas = banco.prepare(`
    SELECT instituicao_id, id, nome, cidade, uf, endereco, site_oficial
    FROM campi
    WHERE ativo = 1
    ORDER BY instituicao_id, nome
  `).all()

  const porInstituicao = agrupar(linhas, 'instituicao_id', compacto)
  salvar('campi.json', porInstituicao)
  return linhas.length
}

function gerarMercado() {
  const linhas = banco.prepare(`
    SELECT curso_id, regiao, demanda, salario_medio, vagas_estagio,
           fonte, fonte_url, tipo_dado, atualizado_em
    FROM mercado_estagios
    ORDER BY curso_id, regiao
  `).all()

  const porCurso = agrupar(linhas, 'curso_id', compacto)
  salvar('mercado.json', porCurso)
  return linhas.length
}

console.log('Gerando dados estaticos em ' + pastaSaida)
const instituicoes = gerarInstituicoes()
const cursos = gerarCursos()
const notas = gerarNotas()
const custos = gerarCustos()
const auxilios = gerarAuxilios()
const campi = gerarCampi()
const mercado = gerarMercado()

banco.close()

console.log('---')
console.log('instituicoes: ' + instituicoes)
console.log('cursos: ' + cursos)
console.log('notas: ' + notas)
console.log('cidades com custos: ' + custos)
console.log('auxilios: ' + auxilios)
console.log('campi: ' + campi)
console.log('mercado: ' + mercado)

if (notas === 0) {
  console.error('Nenhuma nota de corte encontrada no banco.')
  process.exit(1)
}
