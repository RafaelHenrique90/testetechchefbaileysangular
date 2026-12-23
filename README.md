# WhatsApp TechChef (Angular)

Interface para a API Node.js do projeto irmão `../testetechchefbaileys`.

## Executar

Em um terminal, inicie a API:

```powershell
cd ..\testetechchefbaileys
npm install
npm start
```

Em outro terminal, inicie este projeto:

```powershell
npm install
npm start
```

Abra `http://localhost:4200`. A API deve responder em `http://127.0.0.1:3000`.

O service em `src/app/services/whatsapp.service.ts` usa `GET /api/whatsapp/status` para mostrar o QR Code, `GET /api/whatsapp/events` para acompanhar eventos, `GET /api/whatsapp/conversations` para listar contatos e `POST /api/whatsapp/contacts/sync` para pedir nova sincronização. Os contratos estão em `src/app/dto/whatsapp.dto.ts`.

No celular, abra **WhatsApp > Dispositivos conectados > Conectar dispositivo** e escaneie o QR Code. Após conectar, use **Sincronizar contatos**. Se o WhatsApp não reenviar contatos antigos da sessão, exporte a agenda em `.vcf` e use **Importar todos da agenda**. Contatos sem conversa aparecem na lista e podem iniciar uma conversa. A API guarda contatos e mensagens em `../testetechchefbaileys/data/`.

Para validar: `npm run build` e `npm test -- --watch=false`.

Na conversa, abra **Figurinhas sincronizadas** para ver e enviar com um clique as figurinhas recebidas ou enviadas nas conversas sincronizadas. Use **Sincronizar favoritas** para buscar novas ações e tentar recuperar até 100 favoritas antigas da conta. A tela mostra quantos arquivos foram baixados nesta execução da API. Alguns arquivos antigos podem ter expirado. Pacotes salvos apenas no celular podem não ser recuperados.
