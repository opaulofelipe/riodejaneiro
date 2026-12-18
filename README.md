# GeoRio

Jogo de adivinhação geográfica dos bairros do município do Rio de Janeiro, com panoramas Mapillary, mapa Leaflet/OpenStreetMap e interface responsiva.

## Instalação

1. Extraia o ZIP.
2. Envie todos os arquivos e pastas extraídos para a raiz do repositório (incluindo a pasta `vendor`).
3. Habilite o GitHub Pages na branch e pasta desejadas e abra a URL publicada. Nenhuma etapa de compilação é necessária.

Também é possível servir a pasta localmente por HTTP:

```bash
python -m http.server 8000
```

Abra http://localhost:8000 no navegador. É necessária conexão à internet e suporte a WebGL para as imagens e aos servidores de mapas. As bibliotecas foram incluídas na pasta vendor para evitar dependência de CDN no carregamento do código.

## Como jogar

- Cinco rodadas com bairros cariocas sorteados em ordem aleatória.
- Gire a câmera, aproxime e use as setas disponíveis na imagem para explorar por até dois minutos. Depois, o panorama é ocultado e o mapa continua disponível para confirmar o palpite.
- O mapa inicia enquadrando o município do Rio de Janeiro e pode ser ampliado para marcar o local.
- Marque um ponto e confirme. A distância é calculada em relação à coordenada original da rodada, mesmo depois de explorar. O resultado revela o nome oficial do bairro.
- Até 1 km vale 100 pontos. A pontuação decai exponencialmente, com metade dos pontos a cada 250 km adicionais. Uma partida vale até 500.
- O recorde pessoal e os locais recentemente jogados são guardados no navegador. Nenhuma conta do jogador é necessária.

## Dados

O catálogo contém panoramas consultados nos tiles de cobertura do Mapillary em dezembro de 2026, com pontos a pelo menos 10 m de distância e nomes dos bairros atribuídos por interseção com os polígonos oficiais da Prefeitura do Rio de Janeiro/IPP. A fonte é o serviço [Limite de Bairros](https://pgeo3.rio.rj.gov.br/arcgis/rest/services/Hosted/LimitedeBairroshosted/FeatureServer/0). Os polígonos foram simplificados para reduzir o tamanho do arquivo, preservando os limites com precisão aproximada de metros.

O aplicativo prefere bairros ainda não jogados, sequências com vizinhos e setores geográficos de 250 m. O bairro é revalidado pelas coordenadas do panorama efetivamente aberto. Consultas complementares à API do Mapillary também só aceitam pontos dentro dos limites dos bairros do município. A cobertura de panoramas é desigual; o acervo atual é concentrado no Centro e na Zona Sul. Não há garantia de panoramas disponíveis em cada bairro.

As imagens são de colaboradores do Mapillary, licenciadas em CC BY-SA. A atribuição nativa do visualizador é mantida. O mapa usa dados OpenStreetMap, com créditos no mapa. Os nomes reais em placas e fachadas permanecem visíveis. O jogo não insere endereços nem rótulos virtuais de nomes no pavimento.

## Configuração

O arquivo `config.js` contém o Client Access Token informado pelo responsável. Esse tipo de token é usado em código para navegador; poderá ser visto por quem abrir o código do site publicado. Nunca inclua o Client Secret. Se desejar substituir o token, edite somente esse arquivo.

## Validação

- Catalogação municipal conferida pelas geometrias oficiais; os pontos fora dos polígonos são rejeitados.
- Simulação de 500 partidas confirma cinco bairros distintos por partida com o catálogo atual e pontuação inalterada.
- Amostras dos panoramas foram consultadas na API do Mapillary. A disponibilidade de cada imagem e a navegação entre todas as sequências podem variar.

