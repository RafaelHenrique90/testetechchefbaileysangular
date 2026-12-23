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

O service em `src/app/services/whatsapp.service.ts` usa `GET /api/whatsapp/status` para mostrar o QR Code, `GET /api/whatsapp/events` para acompanhar eventos e `POST /api/whatsapp/messages` para enviar texto. Os contratos estão em `src/app/dto/whatsapp.dto.ts`.

No celular, abra **WhatsApp > Dispositivos conectados > Conectar dispositivo** e escaneie o QR Code. O envio fica disponível após a conexão. As mensagens recebidas aparecem enquanto a página estiver aberta; a API não salva histórico.

Para validar: `npm run build` e `npm test -- --watch=false`.
