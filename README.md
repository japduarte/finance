# Finanças em ordem

PWA *mobile-first* para organizar as transferências mensais do João e da Paula.

As transferências são geradas a partir de rubricas configuráveis e agrupadas por pessoa, conta de origem e destino. Cada grupo permite consultar a decomposição das rubricas, marcar o movimento como efetuado e manter o histórico mensal.

Finanças, Património e Património Filha usam ficheiros JSON distintos. A app funciona localmente e pode sincronizar as três secções com o Google Drive.

## Executar localmente

```powershell
python -m http.server 4173
```

Abra `http://localhost:4173` no browser.

## Publicação e versão

O ficheiro `.github/workflows/deploy-pages.yml` publica automaticamente a PWA em GitHub Pages em cada *push* para `main`. Antes da primeira publicação, no repositório GitHub abra **Settings → Pages** e selecione **Source: GitHub Actions**.

Em cada publicação, o título do browser e o canto superior direito da PWA mostram os primeiros sete caracteres do commit (por exemplo, `a1b2c3d`). Assim é possível confirmar exatamente a versão que está aberta. Localmente, o identificador mostrado é `local`.

## Google Drive

Para sincronizar, é necessário criar um OAuth Client ID Google do tipo **Web application**. A primeira sincronização cria `financas-pwa.json` no Drive.

1. Aceda à [Google Cloud Console](https://console.cloud.google.com/), crie ou selecione um projeto.
2. Em **APIs e serviços → Biblioteca**, pesquise por **Google Drive API** e escolha **Ativar**.
3. Em **Google Auth platform**, complete a configuração inicial de marca e público. Sendo uma app pessoal em teste, adicione a sua conta Google (e a da Paula, se necessário) em **Test users**.
4. Abra **Google Auth platform → Clients → Create client**, escolha **Web application** e atribua-lhe um nome, por exemplo `Finanças PWA`.
5. Em **Authorized JavaScript origins**, adicione:
   - `http://localhost:4173` para o teste local;
   - o domínio final onde publicar a app, por exemplo `https://utilizador.github.io`. Não inclua o caminho do repositório.
6. Crie o cliente e copie apenas o **Client ID** (termina em `.apps.googleusercontent.com`). Não é necessário, nem seguro, colocar o *Client secret* na PWA.
7. O Client ID já está configurado na PWA. Ao usar o botão de sincronização, autorize a conta Google: a app cria o ficheiro `financas-pwa.json` no Drive.

Noutro telemóvel, escolha **Dados → Ligar ao Drive**. Se já houver dados locais em qualquer secção, a app pede uma única confirmação antes de os substituir. Depois da autorização Google, a app carrega as cópias disponíveis dos três ficheiros.

As origens JavaScript autorizadas identificam os domínios a partir dos quais a app pode pedir acesso ao Google. A Drive API tem de estar ativada no mesmo projeto Google Cloud. Consulte a documentação oficial sobre [clientes OAuth Web](https://developers.google.com/identity/sign-in/web/server-side-flow) e [ativação da Drive API](https://developers.google.com/workspace/drive/api/quickstart/js).

## Documentação

A especificação funcional e o modelo de dados estão em [ESPECIFICACAO_FUNCIONALIDADE_1.md](ESPECIFICACAO_FUNCIONALIDADE_1.md).

## Cópias de segurança

Em **Dados**, use **Exportar** ou **Importar** junto de **Finanças**, **Património** ou **Património Filha**. O nome do ficheiro inclui a data local da exportação no formato AAAA-MM-DD. Os ficheiros originais da aplicação e os antigos ficheiros de Património no formato bens.json continuam a poder ser importados. A importação substitui a cópia local da secção escolhida. O envio para o Drive é uma ação separada.

Em **Património Filha**, pode registar saldos por instituição e produto, navegar pelo histórico mensal e consultar o total de cada mês. Cada cartão mostra a diferença em euros e percentagem face ao último saldo anterior do produto. Toque no cartão para consultar o gráfico mensal dos três anos que terminam no ano selecionado. Os dois patrimónios usam o mesmo formulário de registo, com a data predefinida no último dia do mês selecionado, sugestões do próprio histórico e uma observação opcional.

Use **↻** no cabeçalho para gravar no ficheiro `patrimonio_filha-pwa.json` do Google Drive. Para recuperar a cópia, use **Dados → Ligar ao Drive**. Se a cópia ainda se chamar `poupancas-pwa.json`, a app consegue carregá-la e muda-lhe o nome ao sincronizar. As novas exportações chamam-se `patrimonio_filha-pwa-AAAA-MM-DD.json`. Os ficheiros JSON de dados e as exportações com data ficam excluídos do Git e da publicação no GitHub Pages.
