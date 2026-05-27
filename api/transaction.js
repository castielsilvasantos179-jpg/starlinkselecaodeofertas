/**
 * api/transaction.js
 * Função Serverless para Vercel - Consulta status de transação PIX na BlackCatPay
 *
 * Integração com BlackCatPay API v1
 * Documentação: https://docs.blackcatpay.com.br/
 *
 * Endpoint BlackCatPay: GET /api/sales/{transactionId}/status
 * Resposta: { success: true, data: { transactionId, status, paymentMethod, amount, ... } }
 */
module.exports = async (req, res) => {
  // Configurar CORS
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  try {
    const id = req.query.id;
    console.log('[transaction] Consultando ID:', id);

    if (!id) {
      return res.status(400).json({ error: 'ID da transação não fornecido' });
    }

    const apiKey = process.env.BLACKCATPAY_API_KEY;
    if (!apiKey || apiKey === 'sua_api_key_aqui') {
      return res.status(500).json({ error: 'Chave BlackCatPay não configurada' });
    }

    // Endpoint correto conforme documentação: GET /api/sales/{transactionId}/status
    const response = await fetch(`https://api.blackcatpay.com.br/api/sales/${id}/status`, {
      method: 'GET',
      headers: {
        'X-API-Key': apiKey,
        'Accept': 'application/json'
      }
    });

    console.log('[transaction] Status HTTP BlackCatPay:', response.status);
    const text = await response.text();
    console.log('[transaction] Resposta BlackCatPay:', text);

    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      return res.status(500).json({ error: 'Erro ao processar resposta', raw: text });
    }

    // Resposta da rota de status: { success: true, data: { transactionId, status, paymentMethod, amount, ... } }
    const txData = json.data || json;
    const status = txData.status || json.status || 'PENDING';

    const finalResponse = {
      success: true,
      transactionId: txData.transactionId || txData.id || id,
      status: status,
      amount: txData.amount,
      paidAt: txData.paidAt || null,
      // Objeto data original preservado
      data: txData
    };

    console.log('[transaction] Resposta final para ID', id, ':', JSON.stringify(finalResponse));
    return res.status(200).json(finalResponse);

  } catch (err) {
    console.error('[transaction] Erro:', err);
    return res.status(500).json({ error: 'Erro ao consultar transação', detail: String(err) });
  }
};
