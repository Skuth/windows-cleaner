<div align="center">

<img src="src-tauri/icons/128x128.png" width="88" alt="" />

# Windows Cleaner

**Libera espaço no disco do Windows apagando só o que se refaz sozinho.**

[![Versão](https://img.shields.io/github/v/release/Skuth/windows-cleaner?label=vers%C3%A3o&color=7ab7f4)](https://github.com/Skuth/windows-cleaner/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Skuth/windows-cleaner/total?label=downloads&color=6fd68b)](https://github.com/Skuth/windows-cleaner/releases)
![Windows 10 e 11](https://img.shields.io/badge/Windows-10%20e%2011-ebcb4e)

### [Baixar para Windows](https://github.com/Skuth/windows-cleaner/releases/latest)

<img src="docs/screenshots/map.png" alt="A janela do Windows Cleaner: à esquerda, o mapa do disco com um retângulo para cada item; à direita, o total marcado, a lista e o botão de limpar" />

<sub>Imagem com dados de demonstração.</sub>

</div>

## O que é

O disco C: enche de coisa que ninguém pediu para guardar: cache de shader da placa de vídeo, instaladores de driver já instalados, arquivos temporários, logs e sobras de atualização do Windows, cache de navegador e de launcher de jogo.

O Windows Cleaner mede cada uma dessas coisas e desenha o resultado como um mapa: **cada item é um retângulo do tamanho do espaço que ocupa**. Você vê o que pesa, lê em uma frase o que é e o que muda depois de apagar, marca o que quer e limpa.

As regras nasceram de uma limpeza real que liberou 143 GB em um disco de 476 GB.

## Como instalar

1. Abra a [página da última versão](https://github.com/Skuth/windows-cleaner/releases/latest) e baixe o arquivo que termina em `-setup.exe`.
2. Abra o arquivo. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações** e depois em **Executar assim mesmo**. O aviso aparece porque o instalador ainda não tem assinatura digital.
3. Pronto. A partir daí o app **se atualiza sozinho**: quando sai uma versão nova, aparece um aviso no topo da janela.

Feito para Windows 10 e Windows 11 (testado no Windows 11).

## Como usar

| | |
|---|---|
| <img src="docs/screenshots/inspect.png" alt="O ponteiro sobre um retângulo do mapa, com a explicação do item na faixa de baixo" /> | **Passe o mouse** em um retângulo ou em uma linha da lista para ler o que é aquele item e o que muda depois de limpar. |
| <img src="docs/screenshots/confirm.png" alt="A confirmação antes de limpar" /> | **Clique** para marcar ou desmarcar. O total marcado aparece em destaque e vai para o botão. Nada é apagado sem confirmar. |
| <img src="docs/screenshots/summary.png" alt="O resumo depois da limpeza, com o espaço liberado" /> | **Limpe.** No fim, o app mostra quanto espaço voltou e o que ficou de fora. |

Alguns itens do Windows só podem ser medidos e limpos com permissão de administrador. O botão **Reiniciar como administrador** reabre o app com essa permissão; enquanto isso, esses itens aparecem hachurados no mapa.

## O que ele limpa

| Categoria | Itens |
|---|---|
| **Vídeo e jogos** | Cache de shader da NVIDIA, da AMD, da Intel e do DirectX; cache que alguns jogos guardam fora da pasta de instalação |
| **Windows** | Arquivos temporários parados há mais de 24 horas, logs de instalação, despejos e relatórios de erro, cache do Windows Update, sobras de atualizações antigas (só quando o próprio Windows recomenda), Lixeira (desmarcada por padrão) |
| **Instaladores** | Drivers já baixados pelo app da NVIDIA, instaladores de driver de vídeo extraídos pela AMD, versões antigas do Ubisoft Connect, sobras de instaladores |
| **Navegadores** | Cache do Chrome, Edge, Brave, Opera e Firefox |
| **Programas** | Cache do Discord, Spotify, Steam, Epic Games Launcher, Riot Client e Overwolf |
| **Programação** | Caches do Yarn, npm, pnpm, pip, uv, Gradle, NuGet, Go e Electron; navegadores de teste (Cypress, Playwright, Selenium, Puppeteer); caches do VS Code e do Cursor |

Um item só aparece se existir na sua máquina. Quem não programa nunca vê a categoria Programação.

## O que ele nunca faz

- **Não apaga** documentos, fotos, downloads, jogos instalados, saves, senhas, histórico nem favoritos.
- **Não fecha programa nenhum.** Se o programa dono do cache está aberto, o item fica bloqueado até você fechar.
- **Não força arquivo em uso.** O que estiver em uso é pulado e aparece no resumo.
- **Não segue atalho de pasta** (junction ou link simbólico): o atalho é ignorado e o destino fica intacto.
- **Não chega perto das pastas-raiz.** Windows, Arquivos de Programas, a pasta do usuário e as pastas pessoais (Documentos, Área de Trabalho, Downloads, Imagens, Vídeos, Músicas, OneDrive) são recusadas pelo motor de limpeza, mesmo que uma regra apontasse para elas por engano.

Essas travas ficam em `src-tauri/src/fs_ops.rs` e `src-tauri/src/engine.rs`, com testes automatizados para cada uma.

## Desenvolvimento

O app é feito com [Tauri 2](https://tauri.app) (Rust) e uma interface em [Next.js](https://nextjs.org), [shadcn/ui](https://ui.shadcn.com) e [TanStack Table](https://tanstack.com/table).

Você precisa de Node 24, Yarn 1 e Rust (a versão fixada em `rust-toolchain.toml`).

```bash
yarn install
yarn tauri dev        # abre o app em modo de desenvolvimento
```

Para ver a interface sem ler nem apagar nada, abra com dados de demonstração: `?demo` no endereço (com administrador) ou `?demo=limited` (sem). Em desenvolvimento: `http://localhost:3000/?demo`.

```bash
cd src-tauri && cargo test    # testes do motor de limpeza
yarn lint                     # lint da interface
yarn build                    # build da interface (checa os tipos)
```

| Onde | O quê |
|---|---|
| `src-tauri/src/catalog.rs` | A lista de tudo que o app sabe limpar |
| `src-tauri/src/fs_ops.rs` | Medir, apagar e as travas de segurança |
| `src-tauri/src/engine.rs` | Analisar e limpar um item |
| `src/components/cleaner/` | O mapa, a lista e o restante da tela |

## Publicar uma versão

1. Mude o número em `version` no `src-tauri/Cargo.toml` (e no `package.json`, para manter igual).
2. Faça o commit e crie a tag com o mesmo número: `git tag v0.2.0 && git push origin master v0.2.0`.

O GitHub Actions (`.github/workflows/release.yml`) confere se a tag bate com a versão, roda os testes, gera o instalador, assina a atualização e publica a release. Quem já tem o app instalado recebe o aviso de atualização na próxima vez que abrir.

A assinatura usa uma chave privada que fica só no segredo `TAURI_SIGNING_PRIVATE_KEY` do repositório. Para gerar um instalador assinado na sua máquina, veja `.env.example`.
