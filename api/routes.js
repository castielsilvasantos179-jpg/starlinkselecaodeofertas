/**
 * api/routes.js
 * Rotas de API para pagamentos PIX via BlackCatPay (Express - servidor local)
 *
 * Integração com BlackCatPay API v1
 * Documentação: https://docs.blackcatpay.com.br/
 *
 * NOTA: Na Vercel, as funções serverless individuais (create-pix.js, transaction.js, webhook.js)
 * são usadas diretamente. Este arquivo é utilizado apenas pelo server.js para desenvolvimento local.
 */
const express = require('express');
const router = express.Router();

// ─── POST /api/create-pix ────────────────────────────────────────────────────
router.post('/create-pix', async (req, res) => {
  try {
    const body = req.body || {};
    console.log('[create-pix] Recebido:', JSON.stringify(body));

    const apiKey = process.env.BLACKCATPAY_API_KEY;
    if (!apiKey || apiKey === 'sua_api_key_aqui') {
      return res.status(500).json({ error: 'Chave BlackCatPay não configurada.' });
    }

    // 1. Normalização do CPF
    const cpfDigits = String(body.customer?.document || '').replace(/\D/g, '');

    // 2. Normalização do Telefone (apenas números)
    const phoneRaw = String(body.customer?.phone || '').replace(/\D/g, '');

    // 3. Mapeamento de Itens
    const items = (body.items || []).map(item => {
      const unitPrice = Math.max(0, parseInt(item.unit_price || item.unitPrice) || 0);
      if (unitPrice === 0) {
        throw new Error(`Item "${item.name || item.title || 'Produto'}" possui preço inválido (unitPrice deve ser > 0)`);
      }
      return {
        title: (item.name || item.title || 'Produto').substring(0, 255),
        quantity: Math.max(1, parseInt(item.quantity) || 1),
        unitPrice: unitPrice,
        tangible: true
      };
    });

    if (items.length === 0) {
      return res.status(400).json({ error: 'Ao menos um item é obrigatório.' });
    }

    // Validar campos de shipping quando há produtos físicos
    const hasPhysicalItems = items.some(item => item.tangible);
    if (hasPhysicalItems) {
      const requiredShippingFields = ['street', 'street_number', 'neighborhood', 'city', 'state', 'zip_code'];
      for (const field of requiredShippingFields) {
        const value = body.shipping?.[field];
        if (!value || String(value).trim() === '') {
          const fieldLabel = field.replace(/_/g, ' ').charAt(0).toUpperCase() + field.replace(/_/g, ' ').slice(1);
          return res.status(400).json({ error: `Campo de entrega obrigatório: ${fieldLabel}` });
        }
      }
    }

    // 4. Montagem do Payload Final (Conforme Documentação BlackCatPay)
    const blackcatPayload = {
      amount: parseInt(body.amount),
      currency: 'BRL',
      paymentMethod: 'pix',
      items: items,
      customer: {
        name: (body.customer?.name || 'Cliente').substring(0, 255),
        email: body.customer?.email || '',
        phone: phoneRaw,
        document: {
          type: cpfDigits.length === 11 ? 'cpf' : 'cnpj',
          number: cpfDigits
        }
      },
      shipping: {
        name: (body.customer?.name || 'Cliente').substring(0, 255),
        street: (body.shipping?.street || '').substring(0, 255),
        number: String(body.shipping?.street_number || body.shipping?.streetNumber || 'S/N').substring(0, 20),
        neighborhood: (body.shipping?.neighborhood || '').substring(0, 255),
        city: (body.shipping?.city || '').substring(0, 255),
        state: (body.shipping?.state || '').substring(0, 2).toUpperCase(),
        zipCode: String(body.shipping?.zip_code || body.shipping?.zipCode || '').replace(/\D/g, '').substring(0, 8),
        complement: (body.shipping?.complement || '').substring(0, 255)
      },
      pix: {
        expiresInDays: 1
      },
      metadata: body.metadata || { product: 'Starlink' },
      externalRef: body.externalRef || `ORD-${Date.now()}`,
      postbackUrl: process.env.BLACKCATPAY_POSTBACK_URL || `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}/api/webhook`
    };

    console.log('[create-pix] Enviando para BlackCatPay:', JSON.stringify(blackcatPayload));

    const response = await fetch('https://api.blackcatpay.com.br/api/sales/create-sale', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey
      },
      body: JSON.stringify(blackcatPayload)
    });

    const responseStatus = response.status;
    const responseText = await response.text();
    console.log(`[create-pix] Resposta BlackCatPay (${responseStatus}):`, responseText);

    let responseJson;
    try {
      responseJson = JSON.parse(responseText);
    } catch (e) {
      return res.status(500).json({ error: 'Erro ao processar resposta da API', raw: responseText });
    }

    if (responseStatus !== 200 && responseStatus !== 201) {
      return res.status(responseStatus).json({
        error: responseJson.message || responseJson.error || 'Erro na API BlackCatPay',
        details: responseJson,
        status: responseStatus
      });
    }

    // ─── Normalização da Resposta para o Frontend ───────────────────────────
    // A BlackCatPay retorna: { success: true, data: { transactionId, status, paymentData: { qrCode, qrCodeBase64, copyPaste, expiresAt } } }
    const txData = responseJson.data || responseJson;
    const paymentData = txData.paymentData || {};

    // Código copia e cola PIX
    const pixCopyPaste = paymentData.copyPaste || paymentData.qrCode || null;

    // Imagem do QR code
    let pixQrCodeUrl = null;
    if (paymentData.qrCodeBase64) {
      pixQrCodeUrl = paymentData.qrCodeBase64.startsWith('data:')
        ? paymentData.qrCodeBase64
        : `data:image/png;base64,${paymentData.qrCodeBase64}`;
    } else if (pixCopyPaste) {
      pixQrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(pixCopyPaste)}`;
    }

    const normalizedResponse = {
      success: true,
      transactionId: txData.transactionId || txData.id,
      status: txData.status || 'PENDING',
      amount: txData.amount,
      invoiceUrl: txData.invoiceUrl || null,
      pixCode: pixCopyPaste,
      pixQrCodeUrl: pixQrCodeUrl,
      data: {
        ...txData,
        paymentData: {
          ...paymentData,
          copyPaste: pixCopyPaste,
          qrCodeBase64: pixQrCodeUrl
        }
      }
    };

    return res.status(200).json(normalizedResponse);

  } catch (err) {
    console.error('[create-pix] Erro Crítico:', err);
    return res.status(500).json({ error: 'Erro interno', detail: err.message });
  }
});

// ─── GET /api/transaction ────────────────────────────────────────────────────
// Endpoint correto conforme documentação: GET /api/sales/{transactionId}/status
router.get('/transaction', async (req, res) => {
  try {
    const id = req.params.id || req.query.id;
    console.log('[transaction] Consultando ID:', id);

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

    const text = await response.text();
    let json;
    try { json = JSON.parse(text); } catch (e) { json = { raw: text }; }

    const txData = json.data || json;
    const status = txData.status || json.status || 'PENDING';

    const finalResponse = {
      success: true,
      transactionId: txData.transactionId || txData.id || id,
      status: status,
      amount: txData.amount,
      paidAt: txData.paidAt || null,
      data: txData
    };

    console.log('[transaction] Resposta para ID', id, ':', JSON.stringify(finalResponse));
    return res.status(200).json(finalResponse);

  } catch (err) {
    return res.status(500).json({ error: 'Erro ao consultar transação', detail: err.message });
  }
});

module.exports = router;
