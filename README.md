<p align="center">
  <img src="docs/readme/banner.png" alt="Windows Cleaner. Libera espaço no disco do Windows apagando só o que se refaz sozinho." width="100%" />
</p>

<p align="center">
  <a href="https://github.com/Skuth/windows-cleaner/releases/latest"><img src="docs/readme/download.png" alt="Baixar para Windows" width="250" /></a>
</p>

<p align="center">
  <a href="https://github.com/Skuth/windows-cleaner/releases/latest"><img src="https://img.shields.io/github/v/release/Skuth/windows-cleaner?label=vers%C3%A3o&labelColor=101216&color=69c1fc" alt="Versão mais recente" /></a>
  <a href="https://github.com/Skuth/windows-cleaner/releases"><img src="https://img.shields.io/github/downloads/Skuth/windows-cleaner/total?label=downloads&labelColor=101216&color=6ed889" alt="Downloads" /></a>
  <img src="https://img.shields.io/badge/Windows-10%20e%2011-f0c551?labelColor=101216" alt="Windows 10 e 11" />
  <img src="https://img.shields.io/badge/feito%20com-Tauri%202-5edada?labelColor=101216" alt="Feito com Tauri 2" />
</p>

<br />

<p align="center">
  <img src="docs/readme/demo.gif" alt="O app analisa o disco, o usuário desmarca uma categoria no mapa, confirma a limpeza e vê o espaço liberado" width="100%" />
</p>

<p align="center"><sub>Demonstração gravada com dados de exemplo.</sub></p>

<br />

## O disco encheu de coisa que ninguém pediu para guardar

Cache de shader da placa de vídeo, instaladores de driver que já foram instalados, arquivos temporários, logs e sobras de atualização do Windows, cache de navegador e de launcher de jogo. Nada disso é seu, e tudo isso volta sozinho quando for preciso.

O Windows Cleaner mede cada uma dessas coisas e desenha o resultado como um mapa: **cada item é um retângulo do tamanho do espaço que ocupa**. Você vê o que pesa, lê em uma frase o que é e o que muda depois de apagar, marca o que quer e limpa.

As regras nasceram de uma limpeza real que devolveu **143 GB** a um disco de 476 GB.

<br />

## Em três passos

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/readme/step-1.png" alt="O ponteiro sobre um retângulo do mapa, com a explicação do item na faixa de baixo" />
      <br /><br />
      <b>1. Veja o que pesa</b>
      <br />
      Passe o mouse em um retângulo ou em uma linha da lista para ler o que é aquele item e o que muda depois de limpar.
    </td>
    <td width="33%" valign="top">
      <img src="docs/readme/step-2.png" alt="A janela de confirmação antes de limpar" />
      <br /><br />
      <b>2. Marque e confirme</b>
      <br />
      Clique para marcar ou desmarcar. O total marcado aparece em destaque e nada é apagado sem você confirmar.
    </td>
    <td width="33%" valign="top">
      <img src="docs/readme/step-3.png" alt="O resumo depois da limpeza, com o espaço liberado" />
      <br /><br />
      <b>3. Veja o espaço voltar</b>
      <br />
      No fim, o app mostra quanto espaço voltou e o que ficou de fora por estar em uso.
    </td>
  </tr>
</table>

<br />

## O que ele limpa

| | Categoria | Itens |
|---|---|---|
| <img src="docs/readme/dot-graphics.svg" width="12" alt="" /> | **Vídeo e jogos** | Cache de shader da NVIDIA, da AMD, da Intel e do DirectX; cache que alguns jogos guardam fora da pasta de instalação |
| <img src="docs/readme/dot-system.svg" width="12" alt="" /> | **Windows** | Arquivos temporários parados há mais de 24 horas, logs de instalação, despejos e relatórios de erro, cache do Windows Update, sobras de atualizações antigas (só quando o próprio Windows recomenda), Lixeira (desmarcada por padrão) |
| <img src="docs/readme/dot-installers.svg" width="12" alt="" /> | **Instaladores** | Drivers já baixados pelo app da NVIDIA, instaladores de driver de vídeo extraídos pela AMD, versões antigas do Ubisoft Connect, sobras de instaladores |
| <img src="docs/readme/dot-browsers.svg" width="12" alt="" /> | **Navegadores** | Cache do Chrome, Edge, Brave, Opera e Firefox. Senhas, histórico e favoritos ficam |
| <img src="docs/readme/dot-apps.svg" width="12" alt="" /> | **Programas** | Cache do Discord, Spotify, Steam, Epic Games Launcher, Riot Client e Overwolf |
| <img src="docs/readme/dot-developer.svg" width="12" alt="" /> | **Programação** | Caches do Yarn, npm, pnpm, pip, uv, Gradle, NuGet, Go e Electron; navegadores de teste; caches do VS Code e do Cursor |

Um item só aparece se existir na sua máquina. Quem não programa nunca vê a categoria Programação.

<br />

## O que ele nunca faz

- **Não apaga** documentos, fotos, downloads, jogos instalados, saves, senhas, histórico nem favoritos.
- **Não fecha programa nenhum.** Se o programa dono do cache está aberto, o item fica bloqueado até você fechar.
- **Não força arquivo em uso.** O que estiver em uso é pulado e aparece no resumo.
- **Não segue atalho de pasta.** O atalho é ignorado e o destino fica intacto.
- **Não chega perto das pastas-raiz.** Windows, Arquivos de Programas, a pasta do usuário e as pastas pessoais (Documentos, Área de Trabalho, Downloads, Imagens, Vídeos, Músicas, OneDrive) são recusadas pelo motor de limpeza, mesmo que uma regra apontasse para elas por engano.

<br />

## Como instalar

1. Baixe o arquivo que termina em `-setup.exe` na [página da última versão](https://github.com/Skuth/windows-cleaner/releases/latest).
2. Abra o arquivo. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações** e depois em **Executar assim mesmo**. O aviso aparece porque o instalador ainda não tem assinatura digital.
3. Pronto. O app **se atualiza sozinho**: quando sai uma versão nova, aparece um aviso no topo da janela.

Alguns itens do Windows só podem ser medidos e limpos com permissão de administrador, por isso o app pede essa permissão assim que abre. Se você recusar, ele abre do mesmo jeito: esses itens aparecem hachurados no mapa e o botão **Reiniciar como administrador** fica disponível.

Feito para Windows 10 e Windows 11 (testado no Windows 11).

<br />

<details>
<summary><b>Para quem programa</b></summary>

<br />

O app é feito com [Tauri 2](https://tauri.app) (Rust) e uma interface em [Next.js](https://nextjs.org), [shadcn/ui](https://ui.shadcn.com) e [TanStack Table](https://tanstack.com/table). Você precisa de Node 24, Yarn 1 e Rust (a versão fixada em `rust-toolchain.toml`).

```bash
yarn install
yarn tauri dev                # abre o app em modo de desenvolvimento
cd src-tauri && cargo test    # testes do motor de limpeza
yarn lint && yarn build       # lint e build da interface (checa os tipos)
```

Para ver a interface sem ler nem apagar nada, abra com dados de demonstração: `?demo` no endereço (com administrador) ou `?demo=limited` (sem). Em desenvolvimento: `http://localhost:3000/?demo`.

| Onde | O quê |
|---|---|
| `src-tauri/src/catalog.rs` | A lista de tudo que o app sabe limpar |
| `src-tauri/src/fs_ops.rs` | Medir, apagar e as travas de segurança, com um teste para cada uma |
| `src-tauri/src/engine.rs` | Analisar e limpar um item |
| `src/components/cleaner/` | O mapa, a lista e o restante da tela |
| `docs/readme/src/` | Os modelos HTML do banner e das imagens deste README |

**Publicar uma versão**

1. Mude o número em `version` no `src-tauri/Cargo.toml` (e no `package.json`, para manter igual).
2. Faça o commit e crie a tag com o mesmo número: `git tag v0.2.0 && git push origin master v0.2.0`.

O GitHub Actions (`.github/workflows/release.yml`) confere se a tag bate com a versão, roda os testes, gera o instalador, assina a atualização e publica a release. Quem já tem o app instalado recebe o aviso de atualização na próxima vez que abrir.

A assinatura usa uma chave privada que fica só no segredo `TAURI_SIGNING_PRIVATE_KEY` do repositório. Para gerar um instalador assinado na sua máquina, veja `.env.example`.

</details>
