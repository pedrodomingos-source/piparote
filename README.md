# Piparote

Futebol de mesa em 3D para dois telemóveis, ligados diretamente um ao outro (WebRTC).

Jogar: https://pedrodomingos-source.github.io/piparote/

- `piparote/`: o jogo (publicado a partir do ramo `gh-pages`)
- `testes/`: testes do motor e página com dois ecrãs lado a lado
- `icones.py`: gera os ícones

Correr localmente: `python -m http.server 8123 --bind 127.0.0.1` e abrir `http://localhost:8123/piparote/`.

Publicar uma nova versão: `git subtree push --prefix piparote origin gh-pages`

Usa [three.js](https://threejs.org) e [PeerJS](https://peerjs.com), ambos com licença MIT.
