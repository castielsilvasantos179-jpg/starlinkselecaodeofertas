# 🛰️ Starlink Checkout — Sistema de Pagamento via PIX

Sistema completo de checkout para 3 produtos Starlink com integração à API BlackCatPay e webhook de confirmação de pagamentos.

---

## 📦 Estrutura do Projeto

```
starlink-checkout/
├── server.js              # Servidor Express (importa rotas de API)
├── .env                   # Configurações e chaves de API
├── package.json
├── public/
│   ├── index.html         # Página de seleção de produtos
│   ├── checkout-g2.html   # Checkout Starlink G2 (R$ 699,90)
│   ├── checkout-mini.html # Checkout Starlink Mini (R$ 599,90)
│   └── checkout-g3case.html # Checkout Starlink G3 + Case (R$ 999,90)
├── api/
│   ├── routes.js          # Rotas de API para criar PIX e consultar transações
│   ├── webhook.js         # Endpoint de webhook para receber notificações
│   ├── create-pix.js      # Handler Vercel para criar PIX
│   └── transaction.js     # Handler Vercel para consultar transações
```

---

## ⚙️ Configuração

### 1. Instalar dependências
```bash
npm install
```

### 2. Configurar as chaves da BlackCatPay

Edite o arquivo `.env` com suas credenciais:

```env
PORT=3000
BLACKCATPAY_API_KEY=sua_api_key_aqui
BLACKCATPAY_POSTBACK_URL=https://seu-dominio.com/api/webhook
```

> **Onde encontrar as chaves:** Acesse o painel BlackCatPay → Configurações → Chaves de API
> **Documentação:** https://docs.blackcatpay.com.br/

### 3. Iniciar o servidor
```bash
node server.js
```

O servidor iniciará em `http://localhost:3000`

---

## 🌐 Páginas Disponíveis

| Página | URL | Produto | Preço |
|--------|-----|---------|-------|
| Seleção | `/` | Todos os produtos | — |
| Checkout G2 | `/checkout-g2.html` | Starlink G2 | R$ 699,90 |
| Checkout Mini | `/checkout-mini.html` | Starlink Mini | R$ 599,90 |
| Checkout G3+Case | `/checkout-g3case.html` | Starlink G3 + Case | R$ 999,90 |

---

## 📁 Arquivos de API

### `api/routes.js`
Contém as rotas de API para pagamentos (Express local):

- **`POST /api/create-pix`** — Cria uma transação PIX na BlackCatPay
- **`GET /api/transaction/:id`** — Consulta o status de uma transação

### `api/webhook.js`
Contém o endpoint de webhook:

- **`POST /api/webhook`** — Recebe notificações da BlackCatPay

### `api/create-pix.js` e `api/transaction.js`
Handlers Vercel para deploy serverless (compatibilidade com Vercel).

---

## 🔗 Endpoints da API

### `POST /api/create-pix`
Cria uma transação PIX na BlackCatPay.

**Body:**
```json
{
  "amount": 69990,
  "customer": {
    "name": "João Silva",
    "email": "joao@email.com",
    "phone": "11999999999",
    "document": "12345678901"
  },
  "items": [
    {
      "title": "Starlink G2",
      "quantity": 1,
      "unitPrice": 69990,
      "tangible": true
    }
  ],
  "shipping": {
    "street": "Av. Paulista",
    "street_number": "1000",
    "zip_code": "01310000",
    "neighborhood": "Bela Vista",
    "city": "São Paulo",
    "state": "SP"
  },
  "metadata": { "product": "starlink-g2" }
}
```

**Resposta de sucesso (201):**
```json
{
  "success": true,
  "data": {
    "transactionId": "TXN-1733654321-ABC123",
    "status": "PENDING",
    "paymentMethod": "pix",
    "amount": 69990,
    "pix": {
      "qrCode": "00020126...",
      "qrCodeUrl": "https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=...",
      "expiresInDays": 1
    },
    "customer": { ... },
    "items": [ ... ],
    "createdAt": "2025-04-29T10:00:00.000Z"
  },
  "transactionId": "TXN-1733654321-ABC123",
  "calculatedAmount": 69990,
  "pixCode": "00020126...",
  "pixQrCodeUrl": "https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=..."
}
```

**Resposta de erro:**
```json
{
  "error": "Chave BlackCatPay não configurada nas variáveis de ambiente."
}
```

---

### `GET /api/transaction/:id`
Consulta o status de uma transação.

**Exemplo:**
```bash
curl http://localhost:3000/api/transaction/TXN-1733654321-ABC123
```

**Resposta:**
```json
{
  "success": true,
  "data": {
    "transactionId": "TXN-1733654321-ABC123",
    "status": "PAID",
    "paymentMethod": "pix",
    "amount": 69990,
    "pix": { ... },
    "customer": { ... },
    "items": [ ... ]
  },
  "status": "PAID"
}
```

---

### `POST /api/webhook`
Endpoint para receber notificações da BlackCatPay.

**Configure esta URL no painel BlackCatPay como `postbackUrl` ou no `.env` como `BLACKCATPAY_POSTBACK_URL`.**

**Payload recebido:**
```json
{
  "success": true,
  "data": {
    "transactionId": "TXN-1733654321-ABC123",
    "status": "PAID",
    "amount": 69990,
    "paymentMethod": "pix",
    "paidAt": "2025-04-29T10:05:00.000Z",
    "customer": { ... },
    "items": [ ... ],
    "pix": { ... }
  }
}
```

**Status possíveis:**
| Status | Significado |
|--------|-------------|
| `PENDING` | Aguardando pagamento |
| `PAID` | Pagamento confirmado ✅ |
| `COMPLETED` | Transação completada |
| `REFUSED` | Transação recusada |
| `DECLINED` | Transação declinada |
| `REFUNDED` | Estornado |
| `CANCELLED` | Transação cancelada |
| `CHARGEBACK` | Chargeback realizado |

**Resposta esperada:**
```json
{
  "received": true,
  "status": "PAID"
}
```

---

## 📋 Funcionalidades

- ✅ **3 páginas de checkout** independentes para cada produto
- ✅ **Formulário completo** com nome, CPF, e-mail, telefone e endereço de entrega
- ✅ **Máscaras automáticas** para CPF, telefone e CEP
- ✅ **Busca de CEP** automática via ViaCEP
- ✅ **Validação de campos** antes do envio
- ✅ **Geração de QR Code PIX** com imagem e código copia-e-cola
- ✅ **Contagem regressiva** de 30 minutos para expiração
- ✅ **Polling automático** a cada 5 segundos para verificar pagamento
- ✅ **Tela de sucesso** ao confirmar pagamento
- ✅ **Webhook** para receber notificações da BlackCatPay
- ✅ **Design responsivo** para mobile e desktop
- ✅ **Arquivos de API organizados** em pasta separada

---

## 🚀 Deploy em Produção

### Opção 1: Vercel (Recomendado)

1. Faça push do projeto para GitHub
2. Conecte o repositório no Vercel
3. Configure as variáveis de ambiente:
   - `BLACKCATPAY_API_KEY`
   - `BLACKCATPAY_POSTBACK_URL`
4. Deploy automático

### Opção 2: Servidor VPS

1. Um servidor com Node.js (VPS, Railway, etc.)
2. Domínio com HTTPS (obrigatório para webhook)
3. Configurar `BLACKCATPAY_POSTBACK_URL` com a URL pública do servidor

Exemplo com PM2:
```bash
npm install -g pm2
pm2 start server.js --name starlink-checkout
pm2 save
```

---

## 🔒 Segurança

- As chaves de API ficam apenas no servidor (arquivo `.env`)
- O frontend nunca acessa a API BlackCatPay diretamente
- Todas as requisições passam pelo backend Node.js
- Nunca commite o arquivo `.env` no Git
- Valide sempre os webhooks recebidos
- Use HTTPS em produção

---

## 📞 Suporte

Documentação BlackCatPay: https://docs.blackcatpay.com.br/

---

## 📝 Exemplo de Integração com Banco de Dados

Para salvar os pedidos no banco de dados, edite o arquivo `api/webhook.js` na seção `case 'PAID'`:

```javascript
case 'PAID':
  console.log(`✅ PAGAMENTO CONFIRMADO - Transação: ${transactionId}`);
  
  // Exemplo com MongoDB
  const order = await Order.create({
    transactionId: transactionId,
    amount: amount,
    status: 'paid',
    paidAt: new Date(),
    customer: transactionData.customer,
    items: transactionData.items
  });
  
  // Enviar e-mail de confirmação
  await sendConfirmationEmail(order);
  
  // Gerar boleto de entrega
  await generateShippingLabel(order);
  
  break;
```

---

## 🔄 Migração de AnubisPay para BlackCatPay

Se você estava usando AnubisPay anteriormente, aqui estão as principais mudanças:

| Aspecto | AnubisPay | BlackCatPay |
|--------|----------|-------------|
| **Endpoint** | `https://api.anubispay.com/v1/payment-transaction/create` | `https://api.blackcatpay.com.br/api/sales/create-sale` |
| **Autenticação** | `Authorization: Basic {base64}` | `X-API-Key: {api_key}` |
| **Variáveis** | `ANUBISPAY_PUBLIC_KEY`, `ANUBISPAY_SECRET_KEY` | `BLACKCATPAY_API_KEY` |
| **Payload** | `payment_method` (snake_case) | `paymentMethod` (camelCase) |
| **Resposta** | `pix.qrcode` | `pix.qrCode` |
| **Status** | `paid`, `waiting_payment` | `PAID`, `PENDING` |
| **Webhook** | Estrutura com `type`, `data` | Estrutura com `success`, `data` |

Todos os arquivos já foram atualizados para a nova plataforma!
