# Caravela Amarela V25 — parceria com Ângulo Morto

Este pacote contém **só o website da Caravela**. Foi removida a subpágina Ângulo Morto em três idiomas; removidos os redirects, o registo no sitemap, a dependência do formulário criativo e a relação parentOrganization anteriormente declarada.

Na página Para Artistas mantêm-se dois percursos. O primeiro abre a candidatura à Caravela. O segundo é um cartão de parceiro independente, temporariamente não clicável para evitar uma ligação inventada. **Depois de confirmar o domínio do Ângulo Morto**, atualizar `ANGULO_MORTO_PARTNER_URL` no fim de `script.js` para um URL HTTPS real. O cartão passa automaticamente a link externo. Não publicar esta configuração vazia como se o site parceiro já estivesse acessível.

Os modelos de booking, o roster, páginas das bandas, notícias e restante infraestrutura da Caravela mantêm-se independentes. Não foi feita publicação.
