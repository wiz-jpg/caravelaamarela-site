# Caravela Amarela V28 — Oferta integrada para artistas

A página «Para Artistas» apresenta a Caravela como uma oferta única, com dois percursos de entrada:

- **Apresentar o meu projeto** — booking, representação, management e desenvolvimento artístico.
- **Imagem e comunicação** — fotografia, identidade visual, artwork/capas, videoclipes e conteúdos digitais, com uma equipa criativa apresentada como parte da oferta da Caravela.

Não existem cartões de marcas parceiras nem encaminhamentos para websites em preparação. Os dois percursos abrem o mesmo formulário da Caravela, que adapta os campos à natureza do pedido.

## Contactos

- Os pedidos de artistas usam os campos originais e continuam a exigir links para a música/projeto.
- Os pedidos criativos escolhem `request=creative`; links/referências são opcionais e uma breve descrição do trabalho é obrigatória.
- O endpoint `/api/contact` guarda todos os contactos na mesma infraestrutura e identifica os pedidos criativos nos assuntos de email.
- O email atual de contacto continua a ser `booking@caravelaamarela.com`; o encaminhamento interno da equipa criativa deverá ser tratado pela Caravela.

## Metadados

Descrição SEO e OG/Twitter atualizadas nas páginas PT/EN/ES. Reutilizado o cartão social anterior da Caravela, evitando promover uma segunda marca no website da Caravela.

## Verificações

- HTML validado por análise de estrutura; os três idiomas têm dois cartões e um formulário funcional.
- JavaScript do frontend e Worker: verificação de sintaxe com `node --check`.
- Testes de interação em Chromium usando HTML/CSS/JS embebidos, desktop e mobile, 3 idiomas, sem erros de JavaScript nem overflow horizontal.
- Endpoint `/api/contact` testado com D1 simulada: pedido criativo válido e pedido de artista válido aceites; campos em falta rejeitados.
- Não foi testado o envio real de email (sem chave de produção). Não foram publicados ficheiros.
- Conteúdos das bandas e notícias inalterados.
