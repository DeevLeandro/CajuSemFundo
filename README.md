# GULOSO 🥦 — A Jornada NutriHeroica

Jogo de plataforma em React onde o **peso é a mecânica central**:

- 🥦 Legumes emagrecem: mais velocidade, pulo mais alto, passa em túneis estreitos
- 🍕 Pizza/lanches engordam: mais lento, MAS com 70kg+ quebra paredes rachadas
- 💀 100kg = infarto (acompanhe o monitor cardíaco no HUD!)
- 🤖 Inimigos: Refri-Bot (latas de refrigerante), Lixo-Monstro (sacos de lixo)
  e Chef Sombrio (comida envenenada — cuidado com o brilho verde!)
- 💊 Super Vitamina = 8 segundos invencível
- 🍀 3 vidas → GAME OVER
- 15 fases: 1–4 tranquilas, da 5 em diante a dificuldade só sobe até
  "O IMPOSSÍVEL" (fases 13+ não recuperam coração)
- 🎵 Música chiptune e efeitos 100% sintetizados (WebAudio, sem arquivos)
- 📱 Responsivo: layout vertical no celular, horizontal no PC

## Como rodar

```bash
npm install
npm run dev
```

Abra o endereço mostrado no terminal (geralmente http://localhost:5173).

## Build de produção

```bash
npm run build
npm run preview   # testa o build localmente
```

Os arquivos finais ficam em `dist/` — é só hospedar em qualquer
servidor estático (Vercel, Netlify, GitHub Pages...).

## Controles

| Ação    | PC                    | Celular           |
| ------- | --------------------- | ----------------- |
| Mover   | ← → ou A / D          | Botões ◀ ▶        |
| Pular   | Espaço, ↑ ou W        | Botão PULAR       |
| Som     | M (liga/desliga)      | —                 |
| Avançar | Espaço / Enter        | Toque nos botões  |

Dica: pise na **cabeça** dos inimigos para derrotá-los.

## Estrutura

```
guloso-react/
├── index.html          # página raiz do Vite
├── package.json
├── vite.config.js
└── src/
    ├── main.jsx        # bootstrap do React
    ├── App.jsx         # renderiza o jogo
    ├── Guloso.jsx      # o jogo inteiro (componente autocontido)
    └── index.css       # reset global
```

O `Guloso.jsx` é autocontido: dá para copiá-lo para qualquer outro
projeto React e usar `<Guloso />` direto (em Next.js, adicione
`"use client"` no topo do arquivo).
