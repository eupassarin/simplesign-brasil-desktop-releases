// Um "sistema" de exemplo para a integração por link do SimpleSign (https://simplesign.app.br/integracao/), feito com
// o pacote simplesign-brasil. Serve uma página com o botão "Assinar com SimpleSign", entrega o PDF e recebe o assinado
// com o laudo (quem assinou e se vale). Se o app não abrir, a página oferece instalar. Cada assinado recebido ganha um
// "Conferir assinatura", que pede ao SimpleSign que o valide e devolva o laudo.
//
//   npm install simplesign-brasil
//   node simplesign-exemplo.mjs caminho/do/documento.pdf
//   ASSINANTE=52998224725 node simplesign-exemplo.mjs caminho/do/documento.pdf   (só esse CPF ou CNPJ assina)
//
// Depois abra http://localhost:8787, clique no botão, assine no SimpleSign e veja o assinado em ./recebidos/. No app,
// ligue antes "Aceitar pedidos de assinatura por link" em Ajustes › Sistemas. O app é grátis, com todas as funções.
// Em produção, tudo isto é https, os pedidos ficam no banco do seu sistema e cada pedido tem o seu token.

import { createServer } from "node:http"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import { montarLink, montarLinkDeConferir } from "simplesign-brasil"
import { lerRetorno, novoToken, tokenConfere } from "simplesign-brasil/servidor"

const porta = 8787
const base = `http://localhost:${porta}`
const pdf = process.argv[2]
if (!pdf) {
  console.error("Uso: node simplesign-exemplo.mjs caminho/do/documento.pdf")
  process.exit(1)
}

// O módulo do navegador do pacote, que a página importa para abrir o app e saber se ele abriu.
const navegador = readFileSync(fileURLToPath(import.meta.resolve("simplesign-brasil/navegador")))

// Os pedidos: id → o ref, o hash do token (o token não fica guardado), o que pede e se já voltou. No seu sistema, o banco.
const pedidos = new Map()
// Os assinados que já voltaram: ref → o arquivo em ./recebidos/.
const recebidos = new Map()

async function novoPedido(ref, acao) {
  const id = `${acao}-${ref}-${Date.now().toString(36)}`
  const { token, hash } = await novoToken()
  pedidos.set(id, { ref, hash, acao, concluido: false })
  const comum = { documentos: { url: `${base}/documentos/${id}`, nome: `Contrato ${ref}` }, enviar: `${base}/simplesign/retorno/${id}`, sistema: "Sistema de Exemplo", ref, token }
  if (acao === "conferir") return montarLinkDeConferir(comum)
  return montarLink({
    ...comum,
    mensagem: `Contrato ${ref}: confira os valores antes de assinar.`,
    prazo: new Date(Date.now() + 3 * 24 * 3600 * 1000),
    // Quem tem que assinar: com o certificado de outro titular, o SimpleSign não assina.
    assinante: process.env.ASSINANTE || undefined,
  })
}

const atributo = (s) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
const botao = "display:inline-block;padding:.7rem 1.2rem;background:#1d4ed8;color:#fff;border-radius:.5rem;text-decoration:none"

async function pagina() {
  const ref = `PED-${Math.floor(Math.random() * 9000 + 1000)}`
  const conferir = await Promise.all([...recebidos.keys()].map(async (r) => `<p>${r}, já assinado: <a href="${atributo(await novoPedido(r, "conferir"))}">Conferir assinatura</a></p>`))
  return `<!doctype html><meta charset="utf-8"><title>Sistema de exemplo</title>
    <body style="font-family:system-ui;margin:3rem;max-width:42rem">
    <h1>Pedido ${ref} pronto para assinar</h1>
    <p><a href="${atributo(await novoPedido(ref, "assinar"))}" style="${botao}">Assinar com SimpleSign</a></p>
    <p id="aviso" hidden style="padding:1rem;border-radius:.5rem;background:#fef3c7">
      O SimpleSign não abriu. <a id="instalar">Instale o SimpleSign</a> (é grátis), abra uma vez e clique de novo.
    </p>
    ${conferir.join("")}
    <script type="module">
      import { abrirNoSimpleSign, INSTALAR } from "/sdk/navegador.js"
      const aviso = document.getElementById("aviso")
      document.getElementById("instalar").href = INSTALAR
      // O link continua no href (funciona sem JavaScript); com ele, a página sabe se o app abriu.
      for (const a of document.querySelectorAll('a[href^="simplesign:"]')) {
        a.addEventListener("click", (e) => {
          e.preventDefault()
          aviso.hidden = true
          abrirNoSimpleSign(a.href, { aoNaoAbrir: () => (aviso.hidden = false) })
        })
      }
    </script>`
}

async function corpo(req) {
  const partes = []
  for await (const parte of req) partes.push(parte)
  return Buffer.concat(partes)
}

createServer(async (req, res) => {
  const url = new URL(req.url, base)
  const [, rota, id] = url.pathname.split("/")

  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" })
    return res.end(await pagina())
  }

  if (req.method === "GET" && url.pathname === "/sdk/navegador.js") {
    res.writeHead(200, { "content-type": "text/javascript; charset=utf-8" })
    return res.end(navegador)
  }

  // O documento do pedido: o original para assinar, ou o assinado para conferir. Só com o token deste pedido.
  if (req.method === "GET" && rota === "documentos") {
    const pedido = pedidos.get(id)
    if (!pedido || pedido.concluido || !(await tokenConfere(req, pedido.hash))) return res.writeHead(401).end()
    res.writeHead(200, { "content-type": "application/pdf" })
    return res.end(readFileSync(pedido.acao === "conferir" ? recebidos.get(pedido.ref) : pdf))
  }

  // O retorno do SimpleSign: o assinado (ou a conferência, ou a recusa), com o laudo.
  if (req.method === "POST" && url.pathname.startsWith("/simplesign/retorno/")) {
    const pedido = pedidos.get(url.pathname.split("/").pop())
    if (!pedido || pedido.concluido || !(await tokenConfere(req, pedido.hash))) return res.writeHead(401).end()
    let retorno
    try {
      retorno = await lerRetorno(new Request(base, { method: "POST", headers: { "content-type": req.headers["content-type"] ?? "" }, body: await corpo(req) }))
    } catch (e) {
      console.error(`${pedido.ref}: retorno inválido: ${e.message}`)
      return res.writeHead(400).end()
    }
    if (retorno.ref !== pedido.ref) return res.writeHead(400).end()

    for (const d of retorno.documentos) {
      if (d.arquivo) {
        mkdirSync("recebidos", { recursive: true })
        const destino = join("recebidos", `${pedido.ref}-${basename(d.nome)}`)
        writeFileSync(destino, Buffer.from(await d.arquivo.arrayBuffer()))
        recebidos.set(pedido.ref, destino)
        console.log(`${pedido.ref}: assinado recebido em ${destino}`)
      }
      // O laudo numa linha: o veredito e quem assinou. É o que o sistema mostra sem abrir o PDF.
      const quem = d.laudo?.assinaturas.map((a) => `${a.signatario ?? "sem nome"}${a.documento ? ` (${a.documento.tipo} ${a.documento.valor})` : ""}: ${a.indicacao}`) ?? []
      if (d.laudo) console.log(`${pedido.ref}: ${retorno.estado === "validado" ? "conferido" : "laudo"}: ${[d.laudo.resumo, ...quem].join("; ")}`)
    }
    if (retorno.estado === "recusado") console.log(`${pedido.ref}: recusado`)
    pedido.concluido = true // O token não serve de novo.
    return res.writeHead(200).end()
  }

  res.writeHead(404).end()
}).listen(porta, () => console.log(`Abra ${base}`))
