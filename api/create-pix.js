/**
 * api/create-pix.js
 * Função Serverless para Vercel - Cria transação PIX na BlackCatPay
 *
 * Integração com BlackCatPay API v1
 * Documentação: https://docs.blackcatpay.com.br/
 *
 * Estrutura de resposta da BlackCatPay (201 Created):
 * {
 *   "success": true,
 *   "data": {
 *     "transactionId": "TXN-...",
 *     "status": "PENDING",
 *     "paymentMethod": "pix",
 *     "amount": 1000,
 *     "netAmount": 970,
 *     "fees": 30,
 *     "invoiceUrl": "https://...",
 *     "createdAt": "...",
 *     "paymentData": {
 *       "qrCode": "00020126580014br.gov.bcb.pix...",      <- código copia e cola
 *       "qrCodeBase64": "data:image/png;base64,...",       <- imagem do QR code
 *       "copyPaste": "00020126580014br.gov.bcb.pix...",   <- alias do qrCode
 *       "expiresAt": "..."
 *     }
 *   }
 * }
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
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido' });
  }

  try {
    const body = req.body || {};
    console.log('[create-pix] Recebido no frontend:', JSON.stringify(body));

    const apiKey = process.env.BLACKCATPAY_API_KEY;
    if (!apiKey || apiKey === 'sua_api_key_aqui') {
      return res.status(500).json({
        error: 'Chave BlackCatPay não configurada nas variáveis de ambiente.'
      });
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
    //
    // A BlackCatPay retorna SEMPRE no formato:
    //   { success: true, data: { transactionId, status, paymentData: { qrCode, qrCodeBase64, copyPaste, expiresAt } } }
    //
    // CORREÇÃO: acessar responseJson.data.paymentData conforme a documentação oficial.
    // O campo correto para o código copia e cola é paymentData.copyPaste (ou paymentData.qrCode).
    // A imagem do QR code vem em paymentData.qrCodeBase64 como data URI base64.

    const txData = responseJson.data || responseJson;
    const paymentData = txData.paymentData || {};

    // Código copia e cola PIX
    const pixCopyPaste = paymentData.copyPaste || paymentData.qrCode || null;

    // Imagem do QR code (data URI base64 ou URL gerada dinamicamente)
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
      // Campos PIX para o frontend
      pixCode: pixCopyPaste,
      pixQrCodeUrl: pixQrCodeUrl,
      // Objeto data original preservado
      data: {
        ...txData,
        paymentData: {
          ...paymentData,
          copyPaste: pixCopyPaste,
          qrCodeBase64: pixQrCodeUrl
        }
      }
    };

    console.log('[create-pix] Resposta normalizada:', JSON.stringify({
      transactionId: normalizedResponse.transactionId,
      status: normalizedResponse.status,
      pixCode: pixCopyPaste ? pixCopyPaste.substring(0, 30) + '...' : null,
      pixQrCodeUrl: pixQrCodeUrl ? pixQrCodeUrl.substring(0, 50) + '...' : null
    }));

    return res.status(200).json(normalizedResponse);

  } catch (err) {
    console.error('[create-pix] Erro Crítico:', err);
    return res.status(500).json({
      error: 'Erro interno no servidor de checkout',
      detail: err.message
    });
  }
};
