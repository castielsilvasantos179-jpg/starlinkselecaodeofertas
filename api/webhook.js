/**
 * api/webhook.js
 * Função Serverless para Vercel - Recebe notificações de pagamento da BlackCatPay
 *
 * Integração com BlackCatPay API v1
 * Documentação: https://docs.blackcatpay.com.br/
 */

module.exports = async (req, res) => {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  // Apenas POST é permitido
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  try {
    const payload = req.body;
    const timestamp = new Date().toISOString();

    console.log(`[webhook] ${timestamp} - Recebido:`, JSON.stringify(payload));

    // BlackCatPay envia a transação no payload
    // Estrutura esperada: { success: true, data: { transactionId, status, amount, ... } }
    const transactionData = payload.data || payload;
    const status = transactionData.status || payload.status;
    const transactionId = transactionData.transactionId || transactionData.id || payload.id;
    const amount = transactionData.amount || payload.amount;

    // Processar status
    switch (status) {
      case 'PAID':
      case 'COMPLETED':
      case 'paid':
      case 'completed':
        console.log(`[webhook] ✅ PAGAMENTO CONFIRMADO - Transação: ${transactionId}, Valor: R$${(amount / 100).toFixed(2)}`);
        // TODO: Aqui você pode:
        // - Atualizar banco de dados
        // - Enviar e-mail de confirmação
        // - Gerar boleto de entrega
        // - Registrar no sistema de gestão
        break;
      
      case 'PENDING':
      case 'pending':
      case 'WAITING_PAYMENT':
      case 'waiting_payment':
        console.log(`[webhook] ⏳ Aguardando pagamento - Transação: ${transactionId}`);
        break;
      
      case 'REFUSED':
      case 'refused':
      case 'DECLINED':
      case 'declined':
        console.log(`[webhook] ❌ Transação recusada - Transação: ${transactionId}`);
        break;
      
      case 'REFUNDED':
      case 'refunded':
        console.log(`[webhook] 🔄 Transação estornada - Transação: ${transactionId}`);
        break;
      
      case 'CANCELLED':
      case 'cancelled':
        console.log(`[webhook] ⛔ Transação cancelada - Transação: ${transactionId}`);
        break;
      
      case 'CHARGEBACK':
      case 'chargeback':
        console.log(`[webhook] 🔙 Chargeback realizado - Transação: ${transactionId}`);
        break;
      
      default:
        console.log(`[webhook] Status desconhecido: ${status} - Transação: ${transactionId}`);
    }

    return res.status(200).json({ received: true, status: status });
  } catch (err) {
    console.error('[webhook] Erro:', err);
    return res.status(500).json({ error: 'Erro ao processar webhook' });
  }
};
