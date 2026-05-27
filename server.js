require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

// Importar rotas de API
const apiRoutes = require('./api/routes');
const webhookRoutes = require('./api/webhook');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Rotas de API ────────────────────────────────────────────────────────────
// Integração com BlackCatPay (https://docs.blackcatpay.com.br/)
app.use('/api', apiRoutes);
app.use('/api', webhookRoutes);

// ─── Iniciar servidor ────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n🚀 Servidor Starlink Checkout rodando em http://localhost:${PORT}`);
  console.log(`📦 Produtos disponíveis:`);
  console.log(`   → http://localhost:${PORT}/`);
  console.log(`   → http://localhost:${PORT}/checkout-g2.html`);
  console.log(`   → http://localhost:${PORT}/checkout-mini.html`);
  console.log(`   → http://localhost:${PORT}/checkout-g3case.html`);
  console.log(`🔗 API de Pagamento: http://localhost:${PORT}/api/create-pix`);
  console.log(`🔗 Webhook: http://localhost:${PORT}/api/webhook`);
  console.log(`💳 Gateway: BlackCatPay (https://docs.blackcatpay.com.br/)\n`);
});
