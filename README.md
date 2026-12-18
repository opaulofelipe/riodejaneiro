# Onde no Rio?

Jogo minimalista de adivinhação geográfica na cidade do Rio de Janeiro, feito em HTML, CSS e JavaScript puro para rodar diretamente no GitHub Pages.

## Como publicar no GitHub Pages

1. Crie um repositório público no GitHub (por exemplo, `onde-no-rio`).
2. Faça upload dos arquivos `index.html`, `style.css`, `app.js`, `config.js` e `README.md` na raiz do repositório.
3. No repositório, vá em **Settings → Pages**.
4. Em **Build and deployment**, selecione **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`, e clique em **Save**.
5. Em 1 a 2 minutos o jogo estará disponível em `https://SEU-USUARIO.github.io/onde-no-rio/`.

## Regras configuradas

- **5 rodadas** por partida (pontuação máxima de 500 pontos).
- **2 minutos** por rodada; ao encerrar o tempo, o Street View é ocultado e apenas o mapa fica visível para marcar o palpite.
- **Visão 360° travada no ponto** (sem deslocamento pelas ruas e sem rótulos de ruas).
- **Pontuação progressiva (100 a 0)**: 100 pontos até 300 m de erro, caindo progressivamente até 0 pontos a partir de 20 km.
- **Mapa de palpite**: Leaflet + OpenStreetMap, com consulta gratuita do nome do bairro via Nominatim.
- **Economia de cota**: o objeto `StreetViewPanorama` é criado apenas uma vez por sessão e reaproveitado em todas as rodadas.

## Segurança da API Key

Certifique-se no Google Cloud Console (**Google Maps Platform → Chaves e credenciais**) de que sua chave em `config.js` está restrita:
- **Sites (HTTP referrers):** `https://SEU-USUARIO.github.io/*`
- **APIs:** apenas `Maps JavaScript API`.
