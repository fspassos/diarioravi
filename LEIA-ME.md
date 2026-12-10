# Diário do Ravi — como colocar no ar

O app já funciona sozinho, guardando tudo no próprio celular. O Firebase serve para a família inteira usar **o mesmo diário**, cada pessoa com sua própria conta.

## 1. Publicar no GitHub (igual aos outros apps)

1. Crie um repositório novo, por exemplo `diario-ravi`.
2. Envie **todo o conteúdo desta pasta** (incluindo as pastas `css`, `js`, `fonts`, `icons` e `vendor`).
   - Pelo site, o GitHub aceita até 100 arquivos por envio. Se reclamar, envie a pasta `vendor` num segundo envio.
3. Em **Settings → Pages**, escolha a branch `main` e a pasta `/ (root)` e salve.
4. Em um ou dois minutos o app estará em `https://SEU-USUARIO.github.io/diario-ravi/`.
5. No iPhone, abra esse endereço no **Safari** → botão Compartilhar → **Adicionar à Tela de Início**.

Nesse ponto já dá para usar, só no aparelho.

## 2. Criar o Firebase (para a família)

1. Entre em https://console.firebase.google.com com sua conta Google e clique em **Criar projeto**. Nome: `diario-ravi`. O Google Analytics não é necessário.
2. **Contas da família** — no menu da esquerda, *Segurança → Authentication* (ou o link `https://console.firebase.google.com/project/SEU-PROJETO/authentication`) → *Vamos começar*:
   - Em *Método de login*, ative **E-mail/senha** e salve.
   - Na aba *Usuários*, clique em **Adicionar usuário** e crie uma conta para cada pessoa da família (e-mail + senha).
3. **Banco de dados** — no menu da esquerda, *Firestore Database* (ou o link `https://console.firebase.google.com/project/SEU-PROJETO/firestore`) → *Criar banco de dados*:
   - Local: **southamerica-east1 (São Paulo)**.
   - Comece no **modo de produção**.
4. **Regras** — ainda no Firestore, aba **Regras**: apague o que estiver lá, cole o conteúdo do arquivo `firestore.rules` desta pasta, troque os e-mails de exemplo pelos e-mails da família e clique em **Publicar**.
5. **Ligar o app ao Firebase** — clique na engrenagem → *Configurações do projeto* → em *Seus apps*, clique no ícone **Web `</>`**:
   - Apelido: `Diário do Ravi`. Não precisa marcar o Firebase Hosting.
   - O Firebase mostra um bloco `const firebaseConfig = { ... }`. Copie só o que está entre as chaves.
6. Abra o arquivo `firebase-config.js` e troque `null` por esse bloco, assim:

   ```js
   window.FIREBASE_CONFIG = {
     apiKey: "...",
     authDomain: "...",
     projectId: "...",
     storageBucket: "...",
     messagingSenderId: "...",
     appId: "..."
   };
   ```

7. Envie o `firebase-config.js` atualizado para o GitHub.
8. Abra o app no iPhone: vai aparecer a tela de login. Entre com a conta criada no passo 2.
9. Se você já tinha anotado coisas antes do Firebase, toque no **R** (canto de cima) → **Enviar para a nuvem**.

O plano gratuito do Firebase (Spark) é suficiente para o uso da família.

> **Não mexa em** *Usuários e permissões* nem em *Contas de serviço*: a família entra pelo Authentication, não como membro do projeto, e o app não precisa de nenhuma chave privada.

## Privacidade

- A leitura dos prints da creche acontece **dentro do celular**, com os arquivos da pasta `vendor/tesseract`. O print nunca é enviado nem guardado.
- Os dados ficam no seu projeto Firebase, protegidos pelas regras: só os e-mails da lista conseguem ver.
- O `apiKey` do Firebase pode ficar no GitHub sem problema; ele não dá acesso aos dados. Quem protege os dados são as regras e o login.

## Atualizações

Quando eu mandar uma versão nova, é só substituir os arquivos no GitHub. **Não troque o `firebase-config.js`** depois de configurado.
