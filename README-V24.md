# Caravela Amarela — V24 / Arquitetura Caravela + Ângulo Morto

**Estado:** versão de revisão, não publicada automaticamente. Data: 26/10/2026.

## O que mudou

A página Para Artistas mantém as duas escolhas imediatas e uma explicação curta dos modelos de colaboração:

- **Caravela Amarela:** booking, management e desenvolvimento. O roster é seletivo. Há também uma rede de booking pontual com comissão de 20% sobre o cachet artístico dos concertos concretizados através da Caravela, sem exclusividade, mensalidades ou garantia de datas.
- **Ângulo Morto:** link direto para uma página própria e trilíngue, como estúdio criativo e audiovisual. Fotografia, design, identidade visual, artwork, videoclipes e conteúdo digital; com marca e formulário distintos.

A página própria está em `/angulo-morto`, `/en/angulo-morto` e `/es/angulo-morto`. As três rotas foram incluídas no sitemap, nos redirects e nos metadados `hreflang`, Open Graph e Twitter. O rodapé do site passou a ligar ao estúdio.

## Contactos

A Caravela mantém o formulário existente com `formType: artist` no endpoint `/api/contact`.

O novo formulário Ângulo Morto utiliza **o mesmo endpoint seguro**, enviando `formType: creative` com `contactName`, `contactEmail`, `service`, `projectLink` (opcional) e `message`. Os pedidos ficam armazenados no D1 `CONTACTS_DB` com tipo independente e respetivo assunto de email `[Ângulo Morto]`. A tabela existente aceita este novo tipo sem migração de esquema.

O destino atual do formulário criativo é `booking@caravelaamarela.com`, **até ser configurado um email próprio**. Para direcionar para um endereço separado, definir a variável Cloudflare `CREATIVE_NOTIFY_TO` com o destinatário confirmado. Não foi inventado nem criado um email específico do Ângulo Morto.

A submissão real depende das configurações Cloudflare/Resend já utilizadas pelo site (`CONTACTS_DB`, `RESEND_API_KEY`). Se a notificação de email falhar, o sistema mostra um aviso e uma alternativa `mailto` sem afirmar que o email chegou.

## Identidade / imagens

Ângulo Morto usa uma linguagem editorial própria: grafite, branco mineral, acento verde-amarelado, composição descentrada e imagem gráfica geométrica. É uma **proposta visual inicial**, não um logótipo oficial final aprovado.

As fotografias são ativos já disponíveis no projeto Caravela e funcionam como imagens editoriais/ilustrativas. **Não constituem um portefólio verificado de trabalhos do Ângulo Morto.** Substituir por trabalho próprio do estúdio quando existir. Não foram inventados clientes, prémios, projetos executados, testemunhos ou cases.

## Preservação / testes

- Páginas existentes de bandas, roster, notícias e conteúdos não relacionados mantidos; em páginas fora de Para Artistas apenas foram adicionados o link de rodapé para Ângulo Morto e a versão dos ficheiros estáticos (`?v=24`).
- Todas as URLs das notícias e respetiva ordem foram comparadas com a V22: inalteradas.
- Páginas novas e formulário disponíveis em PT, EN e ES.
- HTML analisado para links/ficheiros locais em falta, metadados, headings e campos dos formulários.
- `node --check` passou em `script.js` e `_worker.js`; folha CSS sem erros de parsing.
- Testes do endpoint `creative`: pedido válido guardado em armazenamento D1 simulado; erro 400 para campos obrigatórios em falta; erro 503 quando a base de dados está indisponível.
- O teste visual automatizado no navegador local foi bloqueado pelo ambiente; layout desktop/mobile não deve ser considerado aprovado sem revisão visual num preview Cloudflare/serviço estático.

## Publicação

Pode ser enviado como diretório estático/worker para Cloudflare Pages, depois de aprovação. Antes de publicar, verificar o resultado visual em mobile/desktop, o endereço de notificação do estúdio e testar uma submissão real no ambiente de staging com as integrações Cloudflare ativas. Não houve alteração ao GitHub nem publicação em produção nesta preparação.
