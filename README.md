# Caravela Amarela — V30 (revisão)

Website para Cloudflare Pages, em português, inglês e espanhol.

## Decisões de UX e conteúdo

- Página inicial mais direta: a oferta está visível, o texto de abertura identifica as bandas representadas e os cartões do roster aparecem empilhados no telemóvel (sem exigir deslizar para descobrir a segunda banda).
- EPK WILDCHAINS e Devil of a Woman: mesma sequência e atalhos para vídeo, palcos, imprensa e materiais. As secções descritivas repetitivas foram encurtadas.
- Vídeo live WILDCHAINS: `6YVJHC8Q_Ok`, com acesso à playlist `PLg-h4JKa721tBmtDm91evkmfXFR_f_3Z9`. Os leitores YouTube só são carregados após clique, para reduzir pedidos externos e permitir ao visitante decidir quando os ativar.
- As notícias existentes foram preservadas (ordem relativa e URLs). Acrescentada uma única referência nova, Terra Nova, 27/11/2026, sobre os concertos WILDCHAINS em Aveiro/Viseu; na página inicial e no arquivo do EPK WILDCHAINS.
- A agenda no rodapé não é exibida se não existirem concertos futuros no `assets/data/agenda.json`.
- O formulário de artistas continua a apresentar booking/management e imagem/comunicação como serviços integrados na Caravela; a organização empresarial e comissões não são divulgadas.
- Contactos Ana Almeida (booking) e Sérgio Diogo (press/booking) mantidos da V29.
- Identidade geral, imagens, imprensa restante, páginas e URLs preservadas.

## Pré-publicação

Não publicado. Recomenda-se testar na Cloudflare Pages, em especial:

1. Reprodução e possibilidade de incorporação real do vídeo `6YVJHC8Q_Ok` e playlist Devil of a Woman. A execução no YouTube não pôde ser validada num ambiente com acesso externo bloqueado; existe sempre link direto para a playlist.
2. Envio real de contactos através do worker `/api/contact`, com as credenciais de email e D1 reais. Não foram efetuados envios.
3. Navegação e links nas três línguas em dispositivos reais, bem como a atualização do cache da Cloudflare.

## Regra editorial

A imprensa é atualizada manualmente, com aprovação editorial: uma notícia por acontecimento, sem substituir notícias anteriores e sem publicações automáticas.
