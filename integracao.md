# Integrar o seu sistema com o SimpleSign

> Este arquivo é o contrato da integração, para quem mexe no app. O guia público, com o exemplo para baixar e a
> comparação com outros serviços, é a página [simplesign.app.br/integracao](https://simplesign.app.br/integracao/)
> (`site/src/dados/integracao.ts`). Mudou o contrato aqui, mude lá.

Qualquer sistema — ERP, CRM, sistema próprio, na nuvem ou na rede da empresa — pode pedir que alguém assine um PDF
com o SimpleSign e receber o assinado de volta. Não há servidor do SimpleSign no meio, conta, chave de API nem
configuração no app: o sistema põe um **link** na tela.

1. A pessoa clica em "Assinar com SimpleSign" no seu sistema.
2. O navegador pergunta se pode abrir o SimpleSign. O app abre, baixa o PDF e mostra o pedido: quem pede, a mensagem,
   de onde vem o documento e para onde vai o assinado.
3. A pessoa confere e assina como sempre: com o certificado A1 ou A3 (o PIN é dela), o certificado em nuvem ou a conta gov.br.
   **A assinatura nunca é automática.** Ela também pode recusar.
4. O SimpleSign envia o PDF assinado (ou a recusa) para a URL que veio no link, com um **laudo**: quem assinou, com
   qual certificado, e se a assinatura vale. O seu sistema não precisa abrir o PDF nem implementar a validação.

O mesmo caminho serve para **conferir** um documento que o seu sistema já tem, como um contrato que o fornecedor
devolveu assinado: veja [Conferir um documento](#conferir-um-documento-simplesignvalidar).

Está decidindo entre o SimpleSign e um serviço de assinatura? Comece por
[Para quem está avaliando](#para-quem-está-avaliando).

**A pessoa liga o recurso uma vez**, em Ajustes › Sistemas ("Aceitar pedidos de assinatura por link"). Ele vem
desligado. Desligado, um link que chega só avisa a pessoa e oferece ligar, sem baixar nada. Ligado em seguida, o
pedido abre sozinho. Vale explicar isso no seu sistema, perto do botão.

O seu sistema precisa de duas coisas: um endereço que entrega o PDF e outro que recebe o resultado. Em JavaScript ou
TypeScript, o pacote [`simplesign-brasil`](#sdk-para-javascript-e-typescript) faz o trabalho repetido, e um sistema de
exemplo completo, em Node, está em [sdk/js/exemplo.mjs](../sdk/js/exemplo.mjs).

## O link

```
simplesign://assinar?doc=<url do PDF>&enviar=<url do retorno>&sistema=<nome>&msg=<texto>&ref=<seu id>&token=<token>&prazo=<data>&assinante=<cpf ou cnpj>
```

Cada valor vai codificado como parâmetro de URL (`encodeURIComponent`, `URLSearchParams`, `urllib.parse.urlencode`…).

| Parâmetro | Obrigatório | O que é |
|---|---|---|
| `doc` | sim | De onde baixar o PDF (ou o XML: NF-e, CT-e, eSocial…, veja abaixo). Para vários (até 20), repita: `doc=…&doc=…`. |
| `nome` | não | O nome do PDF para a pessoa ("Contrato 42"). Um por `doc`, na mesma ordem. Sem ele, vale o `Content-Disposition` ou o fim da URL. |
| `enviar` | sim | Para onde o SimpleSign faz o POST com o resultado. |
| `sistema` | não | O nome do seu sistema, como a pessoa o conhece (até 80 caracteres). Sem ele, aparece o domínio de `enviar`. |
| `msg` | não | Uma mensagem para a pessoa: por que assinar, o que conferir (até 500 caracteres; `%0A` quebra a linha). Só é mostrada e nunca entra na assinatura. |
| `ref` | não | O identificador do pedido no seu sistema (até 200 caracteres). Volta no retorno. |
| `token` | não, mas recomendado | Um segredo de uso único que o seu sistema gera para este pedido (até 4096 caracteres). Vai como `Authorization: Bearer <token>`. |
| `prazo` | não | Até quando a pessoa pode assinar, em ISO 8601 (`2026-12-31T18:00:00-03:00`). O padrão são 7 dias e o máximo, 90. |
| `assinante` | não | O CPF ou o CNPJ de quem tem que assinar, com ou sem pontuação. O SimpleSign só assina com o certificado desse titular. |
| `perfil` | não | A política da assinatura do PDF: `ad-rb`, `ad-rt`, `ad-rc`, `ad-ra` (ICP-Brasil) ou `pades-b`, `pades-t`, `pades-lt`, `pades-lta` (sem política). Sem ele, vale a que a pessoa usa. |
| `campo` | não | O nome do campo de assinatura do PDF em que o carimbo visível fica. |
| `pagina` | não | A página do carimbo: um número a partir de 1, ou `ultima`. |
| `x`, `y` | não | O canto inferior esquerdo do carimbo, em pontos do PDF (1/72 de polegada), a partir do canto inferior esquerdo da página. Vêm juntos. |
| `largura`, `altura` | não | O tamanho do carimbo, em pontos. Só valem com `x` e `y`. Sem eles, o tamanho é o do estilo da pessoa. |
| `visivel` | não | `nao` assina sem carimbo visível; `sim`, com. |
| `modo` | não | `rapido` pede a janela pequena do app, só com a página do carimbo e o PIN, em vez da janela inteira. **Só vale para o site do SimpleSign** ([assinar-pelo-site.md](assinar-pelo-site.md)); num link de outro sistema o pedido abre na janela inteira, como sempre. |

Regras:
- `doc` e `enviar` precisam ser **https**. Só `http://localhost` e `http://127.0.0.1` valem, para testes.
- Usuário e senha na URL não valem.
- O link inteiro vai até 32 mil caracteres. Para muitos documentos, prefira URLs curtas.
- Um parâmetro que o SimpleSign não conhece é ignorado. Um valor que ele conhece e não entende (um `perfil` ou um
  `modo` que não existe, um `assinante` que não é CPF nem CNPJ) recusa o link, com o motivo.

### Quem assina e onde fica o carimbo

**`assinante`** responde à pergunta que todo sistema faz ao receber um assinado: foi a pessoa certa? Com ele, o aviso
mostra de quem é o certificado esperado, a tela já abre nesse certificado, e com qualquer outro o SimpleSign não
assina. O que volta, então, foi assinado por quem você pediu. O laudo confirma.

**`perfil`, `campo`, `pagina`, `x`, `y`, `largura`, `altura` e `visivel`** são uma proposta. A tela de assinar abre
assim, o aviso diz o que o sistema pede, e a pessoa ainda pode mudar, porque quem assina é ela. O laudo diz a política
que de fato saiu. Se o seu processo exige uma política, confira o campo `politica` do laudo no retorno.

- Se o PDF tem um campo de assinatura com o nome de `campo`, o carimbo vai para ele. Sem esse campo, vale o resto.
- `x` e `y` posicionam pelo canto inferior esquerdo do carimbo. Numa página A4 (595 × 842 pontos), `x=72&y=72` deixa
  o carimbo a uma polegada da esquerda e de baixo.
- Uma política com carimbo do tempo (`ad-rt` em diante) usa a carimbadora que a pessoa tem em Ajustes. Se a
  carimbadora não responder, a pessoa pode assinar sem o carimbo, e a política cai para a sem carimbo (`ad-rb`): por
  isso, confira a `politica` do laudo.

### O token

O `token` vai no cabeçalho `Authorization: Bearer <token>`:
- no download de cada `doc` que está no **mesmo servidor** de `enviar` (mesmo esquema, host e porta);
- no POST para `enviar`.

Um `doc` em outro servidor é baixado sem o token, por exemplo um link pré-assinado do S3, do Azure Blob ou do GCS.
O SimpleSign guarda o token no cofre do sistema operacional e o apaga depois de enviar o resultado.

Gere um token por pedido. Depois de receber o retorno, não aceite o mesmo token de novo. É assim que o seu sistema
sabe que o retorno corresponde àquele link.

O PDF fica atrás de login? É o token que libera o download, porque o SimpleSign não tem a sessão do navegador. Veja
[Documento protegido](#documento-protegido-site-com-login).

### Botão na página

```html
<a href="simplesign://assinar?doc=https%3A%2F%2Ferp.empresa.com.br%2Fdocs%2F42.pdf&amp;nome=Contrato%2042&amp;enviar=https%3A%2F%2Ferp.empresa.com.br%2Fsimplesign%2Fretorno&amp;sistema=ERP%20Empresa&amp;ref=PED-42&amp;token=3f9c…">
  Assinar com SimpleSign
</a>
```

Ofereça também o download do app para quem ainda não o tem:
[simplesign.app.br/instalar](https://simplesign.app.br/instalar/?baixar). A página baixa o instalador do sistema da
pessoa e mostra como abrir o app na primeira vez, já que o macOS e o Windows avisam.
O navegador não avisa quando o app não está instalado: o clique simplesmente não faz nada.

## O download do PDF

`GET <doc>` com `Accept: application/pdf, application/xml, text/xml` e, se couber, o token. Responda 200 com o PDF
ou o XML. O SimpleSign reconhece pelo conteúdo, não pela extensão nem pelo `Content-Type`.
- O limite é de 50 MB por arquivo e de 2 minutos por download.
- Redirecionamentos são seguidos (até 5), mas nunca de https para http, e o token não vai junto para outro host.
- Um conteúdo que não é PDF nem XML (uma página de login, por exemplo, mesmo que seja HTML bem formado) é recusado, e
  a pessoa vê o erro.

### Documento protegido (site com login)

O SimpleSign é um app no computador da pessoa, não o navegador dela. Ele não tem o cookie da sessão em que ela fez
login no seu sistema, e nem deveria ter: nenhum app de fora consegue ler os cookies do navegador. Um endereço que só
abre com login, portanto, não baixa: o servidor devolve 401, ou redireciona para a tela de login e o SimpleSign recusa
a página por não ser PDF.

Por isso o endereço do PDF precisa aceitar outra autorização, que vem no próprio link. São três jeitos, do mais
indicado para o menos:

**1. O token do link (recomendado).** Ao montar o link, o seu sistema gera um token aleatório para aquele pedido e o
guarda. O endereço do PDF aceita `Authorization: Bearer <token>` no lugar do login. O mesmo token autoriza o retorno.

- Gere pelo menos 128 bits aleatórios (`crypto.randomBytes(24)`, `RandomNumberGenerator.GetBytes(24)`,
  `secrets.token_urlsafe(24)`).
- Guarde só o hash do token (SHA-256), junto com o pedido e a validade, como uma senha.
- No download, confira que o token é **deste** documento, que não venceu e que o pedido ainda está aberto. Compare em
  tempo constante.
- **Não invalide o token no download.** Se a pessoa abrir o link de novo, o SimpleSign pode baixar outra vez. Invalide
  ao receber o retorno.
- Responda **401** a um token que não vale. Não redirecione para a tela de login: o 401 vira uma mensagem clara para a
  pessoa ("o link pode ter vencido ou já ter sido usado").

Em Node, só com a biblioteca padrão:

```js
import { createHash, timingSafeEqual } from "node:crypto"

const hash = (t) => createHash("sha256").update(t).digest()

// pedidos: o seu banco. Ao montar o link: pedidos.salvar({ id, documento, tokenHash: hash(token), expira })
async function baixarParaOSimpleSign(req, res, pedidoId) {
  const auth = req.headers.authorization ?? ""
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : ""
  const pedido = await pedidos.buscar(pedidoId)
  const vale =
    pedido &&
    !pedido.concluido &&
    pedido.expira > Date.now() &&
    token.length > 0 &&
    timingSafeEqual(hash(token), pedido.tokenHash)
  if (!vale) return res.writeHead(401).end()
  res.writeHead(200, { "content-type": "application/pdf" })
  res.end(await arquivos.ler(pedido.documento))
}
```

Em C#, com ASP.NET Core:

```csharp
app.MapGet("/simplesign/documentos/{id}", async (string id, HttpRequest req, Pedidos pedidos, Arquivos arquivos) =>
{
    string auth = req.Headers.Authorization.ToString();
    string token = auth.StartsWith("Bearer ") ? auth[7..] : "";
    var pedido = await pedidos.Buscar(id);
    bool vale = pedido is { Concluido: false } && pedido.Expira > DateTimeOffset.UtcNow && token.Length > 0
        && CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(token)), pedido.TokenHash);
    return vale ? Results.File(await arquivos.Ler(pedido!.Documento), "application/pdf") : Results.Unauthorized();
});
```

O token só vai para o **mesmo servidor de `enviar`**: o mesmo esquema, host e porta. Se o PDF estiver em outro host,
como `arquivos.empresa.com.br` com o retorno em `erp.empresa.com.br`, o download vai sem token. Para esse caso, use
o jeito 2 ou o 3, ou sirva o PDF pelo mesmo host do retorno.

**2. Um endereço temporário assinado.** Se o PDF fica num armazenamento (S3, Azure Blob Storage, Google Cloud
Storage), gere uma URL pré-assinada e ponha em `doc=`. A permissão vai na própria URL, então o token não é preciso
nesse download, e ele continua valendo para o retorno.

- Dê a ela validade curta, de alguns minutos. O download acontece logo depois do clique.
- Se a pessoa abrir o link depois que a URL vencer, o download falha. Gere o link na hora do clique, por exemplo com o
  botão chamando o seu servidor, que devolve o link novo.

```js
// AWS SDK v3
import { GetObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

const doc = await getSignedUrl(s3, new GetObjectCommand({ Bucket: "contratos", Key: "42.pdf" }), { expiresIn: 300 })
```

**3. Um segredo na URL do documento**, como `doc=https://erp.empresa.com.br/docs/42.pdf?chave=…`. É o mais simples de
pôr num sistema antigo, mas a chave fica no histórico do navegador e nos registros do servidor. Por isso ela tem que
ser de uso único, curta e diferente do token do retorno.

O que **não** funciona:
- o cookie de sessão do navegador;
- login com usuário e senha na URL, que o SimpleSign recusa;
- uma página que pede login e depois redireciona para o PDF.

Se o seu sistema só autoriza pelo navegador e não pode ganhar um endereço novo, ele também não conseguiria receber o
assinado. Integrar sempre pede um pouco de código no servidor: o download com token e o retorno.

## O retorno

`POST <enviar>` com `Authorization: Bearer <token>` e um `multipart/form-data`:

| Campo | Quando | O que é |
|---|---|---|
| `pedido` | sempre | O id do pedido no SimpleSign (32 hexadecimais). |
| `estado` | sempre | `assinado`, `recusado` ou, num link de conferir, `validado`. |
| `ref` | se veio no link | O seu `ref`, igual. |
| `arquivo` | `assinado` | O assinado, um por documento, na ordem dos `doc`: o PDF (`application/pdf`) ou o XML (`application/xml`). |
| `nome` | `assinado` | O nome do arquivo assinado, um por documento. |
| `sha256` | `assinado` | O SHA-256 do arquivo assinado, em hexadecimal minúsculo, um por documento. |
| `doc` | `assinado` | A URL de onde veio o original, um por documento. |
| `laudo` | `assinado` | O laudo do arquivo assinado, em JSON (`application/json`), um por documento. Veja [O laudo](#o-laudo). |

Os campos de cada documento vêm na mesma ordem dos `doc` do link: o primeiro `arquivo`, o primeiro `sha256` e o
primeiro `laudo` são do primeiro documento.

Responda **2xx** quando tiver guardado o resultado. Os casos de erro:
- Outra resposta, uma falha de rede ou 5 minutos sem resposta fazem o app tentar de novo, esperando 1 minuto, depois
  2, 4 e assim por diante, até 1 hora entre tentativas, por até 7 dias.
- A pessoa vê o erro e pode pedir "Tentar de novo".
- Redirecionamentos não são seguidos.
- Se o app estiver fechado, a tentativa fica para quando ele abrir.

Um pedido que vence sem resposta, depois do `prazo`, não é enviado. O seu sistema já sabe do prazo.

Confira no seu sistema:
- que o token é o deste pedido e ainda não foi usado;
- que o `ref` é o esperado;
- que o SHA-256 bate com o arquivo;
- no laudo, que o `resumo` é `valido` e que o `documento` de quem assinou é o esperado (com `assinante` no link, o
  SimpleSign já garantiu isso antes de assinar).

O PDF é assinado no padrão PAdES (ICP-Brasil ou gov.br).

### O laudo

O SimpleSign valida o arquivo que acabou de ser assinado, com a cadeia da ICP-Brasil e a consulta de revogação, e
manda o resultado junto. É o mesmo que a tela Validar mostra.

```json
{
  "versao": 1,
  "arquivo": "Contrato 42_assinado.pdf",
  "sha256": "9f2c1e0b…",
  "formato": "PDF",
  "resumo": "valido",
  "mensagem": "A assinatura é válida e o documento não foi alterado depois dela.",
  "revogacaoVerificada": true,
  "validadoEm": "2026-11-29T14:03:21-03:00",
  "assinaturas": [
    {
      "signatario": "MARIA DE SOUZA",
      "documento": { "tipo": "CPF", "valor": "52998224725" },
      "indicacao": "valida",
      "explicacao": "…",
      "nivelLei14063": "qualificada",
      "hierarquia": "ICP-Brasil",
      "tipoCertificado": "A3",
      "emissor": "AC …",
      "certificadoValidoAte": "2027-08-14T23:59:59-03:00",
      "dataAssinatura": "2026-11-29T14:03:18-03:00",
      "politica": "AD-RB v1.3 (PAdES)",
      "politicaConforme": true,
      "cobreDocumentoInteiro": true,
      "revogacao": "nao-revogado"
    }
  ]
}
```

| Campo | O que é |
|---|---|
| `versao` | A versão do laudo. Um campo novo pode aparecer sem ela mudar; um campo que existe não muda de sentido. |
| `resumo` | O veredito do arquivo: `valido`, `invalido`, `indeterminado` ou `sem-assinatura`. |
| `mensagem` | O veredito numa frase, para mostrar a uma pessoa. |
| `sha256` | O SHA-256 do arquivo validado. É o mesmo do campo `sha256` do retorno. |
| `revogacaoVerificada` | Se a revogação dos certificados foi consultada. Sem internet não é, e o resumo fica `indeterminado`. |
| `assinaturas` | Cada assinatura que o arquivo tem. Um PDF que já vinha assinado traz as anteriores também. |
| `signatario` | O nome do titular do certificado. |
| `documento` | O CPF ou o CNPJ do certificado: `tipo` e `valor`, só os dígitos. Só vem de um certificado da ICP-Brasil ou do gov.br. |
| `indicacao` | `valida`, `invalida` ou `indeterminada`; `subIndicacao` e `explicacao` dizem por quê. |
| `nivelLei14063` | Numa assinatura válida: `qualificada` (certificado ICP-Brasil) ou `avancada` (conta gov.br). |
| `politica`, `politicaConforme` | A política de assinatura da ICP-Brasil e se a assinatura a cumpre. |
| `dataAssinatura`, `carimboDoTempo` | A hora declarada e, se houver, o carimbo do tempo (`hora`, `autoridade`, `valido`). |
| `cobreDocumentoInteiro` | Se a assinatura cobre o PDF inteiro, sem nada acrescentado depois. |
| `revogacao` | `nao-revogado`, `revogado`, `desconhecido` ou `nao-verificado`. |

Se a validação não puder ser feita (o computador sem internet, por exemplo), o assinado vai assim mesmo, com um laudo
`indeterminado` e o motivo em `mensagem`.

**O que o laudo é e o que ele não é.** O laudo é uma conveniência: vem do computador de quem assinou, e o que o
autentica é o token do pedido. A prova da assinatura é o arquivo. Um PDF assinado não tem como ser forjado; um JSON,
em tese, tem. Para a maioria dos sistemas, em que quem assina é o próprio usuário, o laudo basta. Se o seu risco
inclui esse usuário adulterar o que o computador dele manda, valide o arquivo no servidor também, com a biblioteca
[SimpleSign](https://github.com/eupassarin/SimpleSign) ou o [VALIDAR do ITI](https://validar.iti.gov.br).

### XML fiscal (NF-e, CT-e, MDF-e, NFS-e, eventos, eSocial, EFD-Reinf)

É o único jeito de assinar XML fiscal no SimpleSign. Quem assina e transmite uma NF-e é o emissor ou o ERP; o app entra
quando esse sistema precisa de um assinador no computador da pessoa (um ERP na web com token A3, que o navegador não
alcança). Uma NF-e aberta à mão no app, ou pedida por um app de IA, só se confere em Validar.

O `doc` pode ser um XML. O SimpleSign reconhece o layout pelo conteúdo (`infNFe`, `infCte`, `infEvento`, a raiz do
eSocial…) e assina cada documento ainda sem assinatura, no padrão que a SEFAZ pede: XML-DSig enveloped, com e-CNPJ ou
e-CPF da ICP-Brasil, SHA-1 nos layouts da SEFAZ, sem carimbo do tempo. Num lote `enviNFe`, todas as notas. A conta
gov.br não assina XML. Um XML que não é de nenhum layout assina em XAdES, com a política ICP-Brasil.

O XML assinado volta em `arquivo` exatamente como saiu da assinatura. Mande à SEFAZ esses bytes, sem reformatar nem
reindentar: qualquer mudança, até de espaço, quebra a assinatura (rejeições 297/298). Antes de produção, confira com a
homologação da SEFAZ.

## SDK para JavaScript e TypeScript

O pacote [`simplesign-brasil`](https://www.npmjs.com/package/simplesign-brasil) é opcional: tudo o que ele faz está
neste contrato e dá para fazer em qualquer linguagem. O código fica em [sdk/js](../sdk/js), e o README de lá é a
página dele no npm. Sem dependências; o servidor usa só `Request`, `FormData` e Web Crypto.

| Entrada | O que tem |
|---|---|
| `simplesign-brasil` | `montarLink` e `montarLinkDeConferir`, que montam o link com as regras deste contrato e lançam `LinkInvalido` com o mesmo motivo que o app daria; `lerLaudo` e os tipos do laudo e do retorno. |
| `simplesign-brasil/navegador` | `abrirNoSimpleSign`, que abre o link e diz se o app abriu (a página perde o foco) ou não, para mostrar o "instale o SimpleSign"; `INSTALAR`, o endereço de instalar. |
| `simplesign-brasil/servidor` | `novoToken` (o token e o hash dele), `tokenConfere` e `lerRetorno`, que lê o multipart e confere o SHA-256 de cada arquivo. |

O SDK e o app conferem as mesmas fixtures (`sdk/js/fixtures`): os links que o SDK monta o app entende igual
(`SdkTests`), os que o SDK recusa o app recusa com a mesma mensagem, o laudo que o app manda é o que o SDK lê, e o
retorno sai na ordem de campos que o SDK espera (`PedidosPorLinkTests`). Mudou uma regra do link, um campo do laudo ou
a ordem do retorno: mude os dois lados e a fixture, e publique uma versão nova do pacote
([publicar-versao.md](publicar-versao.md)).

## Conferir um documento (`simplesign://validar`)

O seu sistema recebeu um PDF assinado por alguém de fora e quer saber se a assinatura vale? Ponha um botão "Conferir
assinatura":

```
simplesign://validar?doc=<url do documento>&enviar=<url do retorno>&sistema=<nome>&ref=<seu id>&token=<token>
```

1. A pessoa clica. O SimpleSign abre, baixa o documento e avisa: o sistema pede uma conferência, e nada é assinado.
2. Ela clica em "Conferir". O documento abre na tela Validar, com o resultado completo.
3. Se o link trouxe `enviar`, o SimpleSign faz o POST com o laudo de cada documento.

Os parâmetros são os do link de assinar: `doc` (até 20), `nome`, `sistema`, `msg`, `ref`, `token` e `prazo`. Os que
só fazem sentido para assinar (`assinante`, `perfil`, a posição do carimbo) são ignorados. O `doc` pode ser um PDF ou
um XML assinado.

**`enviar` é opcional.** Sem ele, a conferência fica só na tela da pessoa e nada volta ao sistema. É o jeito mais
simples de dar ao usuário um validador de ICP-Brasil: um link, sem endpoint de retorno. Sem `enviar`, o token
acompanha os documentos do mesmo servidor do primeiro `doc`.

Com `enviar`, o retorno é um `POST` multipart como o de assinar, sem o arquivo:

| Campo | O que é |
|---|---|
| `pedido`, `ref` | Como no retorno de assinar. |
| `estado` | `validado`, ou `recusado` se a pessoa não quis conferir. |
| `nome`, `doc` | O nome e a URL de cada documento, na ordem do link. |
| `sha256` | O SHA-256 do documento que o SimpleSign baixou e validou. Compare com o do arquivo que você tem. |
| `laudo` | O [laudo](#o-laudo) de cada documento. |

Vale o mesmo aviso do laudo: ele vem do computador da pessoa. Serve para o sistema mostrar "assinado por Fulano, CPF
tal, válido" e registrar a conferência; a prova continua sendo o arquivo.

## Depurar a integração

Tudo o que o SimpleSign sabe sobre os seus links está na tela **Integrações** (no menu, em Trabalho), no computador
em que você está testando:

- **Testar um link.** Cole o link que o seu sistema monta. O SimpleSign diz o que entendeu (o que o link pede, cada
  documento e se o download dele leva o token, para onde vai o retorno, quem assina, a proposta, o prazo) e avisa do
  que vale arrumar: sem token, um documento em outro servidor baixado sem o token, http fora de teste. Um link que não
  serve volta com o motivo. Nada é baixado e nenhum pedido é criado.
- **Os pedidos por link.** Cada pedido que chegou, de qualquer estado, por 90 dias (o documento baixado do seu
  servidor sai com 7), com busca e filtros: de onde veio o documento, para onde foi o resultado, quantas tentativas, o
  erro e o começo do que o seu servidor respondeu numa falha. "Reenviar" tenta na hora, sem esperar a próxima
  tentativa. "Copiar o laudo" leva o JSON que vai no campo `laudo`.

Os erros mais comuns:

| O que aparece | O que é |
|---|---|
| Nada abre ao clicar | O SimpleSign não está instalado. O navegador não avisa. |
| "Os pedidos por link estão desligados" | A pessoa ainda não ligou o recurso em Ajustes › Sistemas. |
| "respondeu 401 ao baixar o PDF" | O endereço do documento não aceitou o token (ou exige o login do navegador). |
| "O que … mandou não é um PDF nem um XML" | O servidor devolveu uma página (a de login, quase sempre) no lugar do arquivo. |
| "respondeu 4xx/5xx" no envio | O seu endpoint de retorno recusou o POST. O registro mostra o começo da resposta. |
| "Este documento foi pedido para o CPF …" | O link tem `assinante` e a pessoa escolheu o certificado de outro titular. |

## Para quem está avaliando

**Serve para o meu caso?** Serve quando quem assina tem certificado ICP-Brasil (A1, A3 em token ou cartão, ou em
nuvem) ou conta gov.br, e está num computador com Windows, macOS ou Linux em que pode instalar o app. É o caso do
usuário do próprio ERP: o contador, o advogado, o médico, o representante legal da empresa. Um serviço de assinatura
serve melhor quando quem assina é um cliente de fora, sem certificado, no celular, que recebe um link por e-mail ou
WhatsApp e assina com um código. O SimpleSign não cobre esse caso: cada pessoa assina no próprio computador, com o
certificado ou a conta gov.br dela.

**O que o meu sistema deixa de implementar?** Falar com token A3 (PKCS#11), certificado em nuvem e gov.br. Montar a
assinatura PAdES com a política da ICP-Brasil e o carimbo do tempo. Assinar XML fiscal no layout da SEFAZ. Validar a
cadeia e a revogação. Com o laudo e o `assinante`, também descobrir quem assinou. Com `simplesign://validar`, validar
o que chega de terceiros.

**E o que ainda implementa?** Dois endereços no servidor: um que entrega o documento com o token, outro que recebe o
retorno. E guardar o assinado. O [exemplo em Node](../sdk/js/exemplo.mjs) faz os dois, e mais o botão de conferir,
num arquivo só, com o pacote `simplesign-brasil`.

**Quanto custa, e quem paga?** Nada, para integrar. Não há cobrança por documento nem por assinatura, conta do seu
sistema ou chave de API, e o app de quem assina é grátis, com todas as funções: assinar ou conferir, com um documento
ou com vários no mesmo link, com o retorno e o laudo.

**O que prova a assinatura?** O arquivo. Um PDF assinado em PAdES com certificado ICP-Brasil é uma assinatura
qualificada pela Lei 14.063; com a conta gov.br, avançada. Qualquer validador confere, a começar pelo
[VALIDAR do ITI](https://validar.iti.gov.br). Não existe um "certificado de conclusão" do SimpleSign, porque não
precisa: a prova está no próprio documento e não depende de o SimpleSign continuar existindo.

**Onde ficam os documentos?** Vão do seu servidor para o computador de quem assina, e voltam. Não passam por servidor
do SimpleSign: não há cadastro do documento, cópia na nuvem nem conta. O original baixado sai sozinho do computador em
7 dias, e o assinado fica onde a pessoa escolheu.

**Tem webhook, status, API?** O retorno é o webhook: um POST quando a pessoa assina, confere ou recusa, com novas
tentativas por até 7 dias. Não há consulta de status. Enquanto o retorno não chega, o pedido está com a pessoa, ou
venceu no `prazo`, que foi o seu sistema quem deu.

**Tem ambiente de teste?** Não é preciso um ambiente à parte. O exemplo roda em `http://localhost`, que o SimpleSign
aceita para testes, e "Testar um link" confere o link sem baixar nada. Para assinar sem um certificado ICP-Brasil,
importe um .pfx qualquer no app, até um autoassinado, e assine no perfil sem política (`perfil=pades-b`). O laudo vem
como não confiável, porque a cadeia não é da ICP-Brasil, e sem `documento`: é o esperado. Um laudo `valido` só com um
certificado ICP-Brasil de verdade. O app grátis basta para testar tudo, com um documento por link.

**Quais são os limites?**
- O app precisa estar instalado, e a pessoa liga o recurso uma vez. O navegador não diz se o app existe.
- Não roda no celular.
- Ninguém assina sem a pessoa: não há assinatura em lote no servidor nem robô.
- Um link é um pedido para uma pessoa. Para várias no mesmo documento, o seu sistema faz um pedido por pessoa, em
  sequência, entregando a cada uma o PDF já assinado pela anterior.

## Segurança

O link vem de fora, e qualquer um pode montar um. Por isso:
- Nada sai do computador antes de a pessoa assinar, e uma recusa envia só o estado.
- O aviso mostra em destaque o domínio que recebe o assinado. Se o PDF vier de outro domínio, a pessoa vê um alerta.
- Só https, com limites de tamanho, conferência de que o conteúdo é PDF ou XML e nomes de arquivo saneados.
- O mesmo link aberto de novo, com o pedido ainda pendente, mostra o mesmo pedido em vez de criar outro.
- Com `assinante` no link, só o certificado desse CPF ou CNPJ assina os documentos do pedido.
- Num link de conferir, nada é assinado, e o laudo só sai depois de a pessoa clicar em "Conferir".

## Perguntas frequentes

**Clicaram no link e nada abriu, ou apareceu "Os pedidos por link estão desligados".** Ligue em
Ajustes › Sistemas. Se nada abriu, o SimpleSign não está instalado.

**Como sei quem assinou, sem validar o PDF?** Pelo `laudo` do retorno: o nome, o CPF ou o CNPJ do certificado e se a
assinatura vale. Para exigir uma pessoa, ponha `assinante` no link.

**Dá para escolher onde fica o carimbo e a política?** Dá para propor, com `campo`, `pagina`, `x`, `y` e `perfil`. A
pessoa ainda pode mudar na tela.

**O app precisa estar aberto?** Não. O link abre o app. Para o reenvio de um resultado que falhou, o app precisa estar
aberto. A opção "Abrir com o sistema" em Ajustes ajuda.

**Funciona com o meu sistema na nuvem?** Sim. Quem baixa o PDF e envia o resultado é o app, saindo para a internet
como um navegador. O seu sistema não precisa enxergar o computador da pessoa.

**Dá para assinar sem a pessoa?** Não. A assinatura digital vale como a assinatura à mão, e só a pessoa, com o PIN, o token
ou a conta gov.br dela, assina.

**Onde fica o assinado no computador?** Onde a pessoa escolheu em Ajustes › Salvar. O original baixado fica na pasta
de dados do app e sai sozinho depois de 7 dias.

## Testar

O exemplo usa o pacote do próprio repositório (compile antes):

```bash
cd sdk/js && npm install && npm run build
```

```bash
cd sdk/js && npm run exemplo -- caminho/do/documento.pdf
```

Abra http://localhost:8787, clique em "Assinar com SimpleSign", assine e veja o arquivo em `sdk/js/recebidos/`. O
terminal mostra o laudo recebido, e a página ganha um "Conferir assinatura" para cada assinado, que abre um link
`simplesign://validar`. Sem o app instalado, o clique mostra o aviso de instalar depois de 2,5 segundos. Para testar
o `assinante`:

```bash
cd sdk/js && ASSINANTE=52998224725 npm run exemplo -- caminho/do/documento.pdf
```

Antes de clicar, cole o link em Integrações › Testar um link para ver o que o SimpleSign entende dele.

Para testar o app com todas as opções do link, use a bancada. Ela abre em http://127.0.0.1:8790 e tem um link para cada
caso:

- de assinar: prazo, assinante, as oito políticas, o carimbo (página, posição, campo), vários documentos e as falhas
  de download e de retorno;
- de validar: ICP-Brasil, gov.br, duas assinaturas, sem assinatura;
- os links de `fixtures/links.json` que o app tem que recusar.

Cada caso tem um botão que entrega o link ao app em desenvolvimento pelo `abrir-link.sh`. A página mostra os retornos
que chegam.

```bash
cd sdk/js && npm run build && npm run bancada
```

No macOS, só um `.app` registra o esquema `simplesign://`. Clicar no link abre o app empacotado
(`rodar.sh --pacote` ou `empacotar.sh`), não o que roda em desenvolvimento. Para testar com o app em desenvolvimento
(`rodar.sh`):
1. Copie o link: clique com o botão direito no botão e escolha "Copiar link".
2. Entregue-o ao app com o comando abaixo, que faz o papel do clique.

```bash
bash src/SimpleSign.Desktop/scripts/abrir-link.sh "<o link copiado>"
```

Sem o link, o script pega um novo no sistema de exemplo, se ele estiver rodando na porta 8787:

```bash
bash src/SimpleSign.Desktop/scripts/abrir-link.sh
```

No Windows e no Linux, o clique já chega ao app em desenvolvimento.
