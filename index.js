const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, makeInMemoryStore } = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const P = require('pino');
const { db } = require('./firebase-config');
const qrcode = require('qrcode-terminal');
// const readline = require('readline'); // removido: não perguntaremos mais
const fs = require('fs');
const dbpg = require('./db');
const axios = require('axios');
const crypto = require('crypto');
const fetch = require('node-fetch');

// Constantes
const ADMIN_PRINCIPAL = '258857745146@s.whatsapp.net';
let isBotActive = false;
let retryCount = 0;
const maxRetries = 5;

// Configurações da API M-Pesa Vodacom
let MPESA_CONFIG = {
    baseURL: 'https://api.vm.co.mz',
    apiKey: 'fnhokgulsba8964b8zukloruahyivhdd',
    publicKey: 'MIICIjANBgkqhkiG9w0BAQEFAAOCAg8AMIICCgKCAgEAszE+xAKVB9HRarr6/uHYYAX/RdD6KGVIGlHv98QKDIH26ldYJQ7zOuo9qEscO0M1psSPe/67AWYLEXh13fbtcSKGP6WFjT9OY6uV5ykw9508x1sW8UQ4ZhTRNrlNsKizE/glkBfcF2lwDXJGQennwgickWz7VN+AP/1c4DnMDfcl8iVIDlsbudFoXQh5aLCYl+XOMt/vls5a479PLMkPcZPOgMTCYTCE6ReX3KD2aGQ62uiu2T4mK+7Z6yvKvhPRF2fTKI+zOFWly//IYlyB+sde42cIU/588msUmgr3G9FYyN2vKPVy/MhIZpiFyVc3vuAAJ/mzue5p/G329wzgcz0ztyluMNAGUL9A4ZiFcKOebT6y6IgIMBeEkTwyhsxRHMFXlQRgTAufaO5hiR/usBMkoazJ6XrGJB8UadjH2m2+kdJIieI4FbjzCiDWKmuM58rllNWdBZK0XVHNsxmBy7yhYw3aAIhFS0fNEuSmKTfFpJFMBzIQYbdTgI28rZPAxVEDdRaypUqBMCq4OstCxgGvR3Dy1eJDjlkuiWK9Y9RGKF8HOI5a4ruHyLheddZxsUihziPF9jKTknsTZtF99eKTIjhV7qfTzxXq+8GGoCEABIyu26LZuL8X12bFqtwLAcjfjoB7HlRHtPszv6PJ0482ofWmeH0BE8om7VrSGxsCAwEAAQ==',
    businessShortCode: 'Conducao#2024',
    passkey: 'Conducao#2024',
    environment: 'sandbox'
};

// Tentar carregar configuração do M-Pesa
try {
    const mpesaConfig = require('./mpesa-config.js');
    MPESA_CONFIG = { ...MPESA_CONFIG, ...mpesaConfig };
    console.log('✅ Configuração M-Pesa carregada com sucesso');
} catch (error) {
    console.log('⚠️ Arquivo mpesa-config.js não encontrado. Usando configurações padrão.');
    console.log('💡 Copie mpesa-config.example.js para mpesa-config.js e configure suas credenciais');
}

// Configurações da API PayMoz (nova implementação)
let PAYMOZ_CONFIG = {
    baseURL: 'https://paymoz.tech/api',
    apiKey: 'pk_your_api_key_here', // Substitua pela sua API key da PayMoz
    timeout: 30000
};

// Tentar carregar configuração da PayMoz
try {
    const paymozConfig = require('./paymoz-config.js');
    PAYMOZ_CONFIG = { ...PAYMOZ_CONFIG, ...paymozConfig };
    console.log('✅ Configuração PayMoz carregada com sucesso');
} catch (error) {
    console.log('⚠️ Arquivo paymoz-config.js não encontrado. Usando configurações padrão.');
    console.log('💡 Crie paymoz-config.js com sua API key da PayMoz');
}

// Configuração dos cartões SIM com sistema circular infinito
const SIM_CARDS_CONFIG = {
    telefone1: {
        nome: "Telefone 1",
        webhook: "https://trigger.macrodroid.com/ef4e8267-fe42-4203-9fb7-ff84b2f0cdf0/Pagamento",
        cartoes: [
            {
                id: "sim1_1",
                nome: "SIM 1 - Telefone 1",
                limiteTransferencias: 10,
                transferenciasUsadas: 0,
                ativo: true,
                ultimoUso: null
            },
            {
                id: "sim1_2", 
                nome: "SIM 2 - Telefone 1",
                limiteTransferencias: 10,
                transferenciasUsadas: 0,
                ativo: true,
                ultimoUso: null
            }
        ]
    },
    telefone2: {
        nome: "Telefone 2", 
        webhook: "https://trigger.macrodroid.com/6d27a21c-e691-4bf3-aa9f-99afb8af7f4a/Pagamento",
        cartoes: [
            {
                id: "sim2_1",
                nome: "SIM 1 - Telefone 2",
                limiteTransferencias: 10,
                transferenciasUsadas: 0,
                ativo: true,
                ultimoUso: null
            },
            {
                id: "sim2_2",
                nome: "SIM 2 - Telefone 2", 
                limiteTransferencias: 10,
                transferenciasUsadas: 0,
                ativo: true,
                ultimoUso: null
            }
        ]
    }
};

// Ordem circular dos cartões (primeiro telefone primeiro, depois segundo)
const ORDEM_CIRCULAR = [
    "sim1_1", // SIM 1 - Telefone 1
    "sim1_2", // SIM 2 - Telefone 1  
    "sim2_1", // SIM 1 - Telefone 2
    "sim2_2"  // SIM 2 - Telefone 2
];

let indiceCircularAtual = 0; // Controla qual cartão usar no momento

// Função para obter próximo cartão disponível na ordem circular
function getNextAvailableCard() {
    let tentativas = 0;
    const maxTentativas = ORDEM_CIRCULAR.length * 2; // Evita loop infinito
    
    while (tentativas < maxTentativas) {
        const cartaoId = ORDEM_CIRCULAR[indiceCircularAtual];
        const cartao = findCardById(cartaoId);
        
        if (cartao && cartao.ativo) {
            const transferenciasRestantes = cartao.limiteTransferencias - cartao.transferenciasUsadas;
            
            if (transferenciasRestantes > 0) {
                console.log(`🎯 Cartão selecionado: ${cartao.nome} (${transferenciasRestantes} transferências restantes)`);
                return cartao;
            } else {
                console.log(`⚠️ Cartão ${cartao.nome} atingiu o limite de ${cartao.limiteTransferencias} transferências`);
                cartao.ativo = false; // desativa o cartão quando atingir o limite
            }
        }
        
        // Avançar para próximo cartão na ordem circular
        indiceCircularAtual = (indiceCircularAtual + 1) % ORDEM_CIRCULAR.length;
        tentativas++;
    }
    
    return null; // Nenhum cartão disponível
}

// Função para encontrar cartão por ID
function findCardById(cartaoId) {
    for (const telefone of Object.values(SIM_CARDS_CONFIG)) {
        for (const cartao of telefone.cartoes) {
            if (cartao.id === cartaoId) {
                return cartao;
            }
        }
    }
    return null;
}

// Função para registrar uma transferência em um cartão
function registrarTransferencia(cartao) {
    if (cartao.transferenciasUsadas < cartao.limiteTransferencias) {
        cartao.transferenciasUsadas++;
        cartao.ultimoUso = new Date();
        console.log(`✅ Transferência registrada no ${cartao.nome} (Total usadas: ${cartao.transferenciasUsadas}/${cartao.limiteTransferencias})`);
    } else {
        console.log(`❌ Cartão ${cartao.nome} já atingiu o limite de ${cartao.limiteTransferencias} transferências`);
        cartao.ativo = false;
    }
}

// Função para distribuir MB entre múltiplos cartões se necessário
function distributeMB(mbTotal) {
    const distribuicao = [];
    let mbRestante = mbTotal;
    let indiceInicial = indiceCircularAtual;
    
    // Tentar distribuir começando do cartão atual
    while (mbRestante > 0) {
        const cartaoId = ORDEM_CIRCULAR[indiceCircularAtual];
        const cartao = findCardById(cartaoId);
        
        if (cartao && cartao.ativo) {
            const mbDisponivel = cartao.limiteMB - cartao.mbUsado;
            const mbParaEsteCartao = Math.min(mbRestante, mbDisponivel);
            
            if (mbParaEsteCartao > 0) {
                distribuicao.push({
                    cartaoId: cartao.id,
                    cartaoNome: cartao.nome,
                    mbEnviar: mbParaEsteCartao
                });
                
                mbRestante -= mbParaEsteCartao;
                console.log(`📊 Distribuindo ${mbParaEsteCartao}MB via ${cartao.nome}`);
            }
        }
        
        // Avançar para próximo cartão
        indiceCircularAtual = (indiceCircularAtual + 1) % ORDEM_CIRCULAR.length;
        
        // Se deu uma volta completa e ainda tem MB restante, parar
        if (indiceCircularAtual === indiceInicial && mbRestante > 0) {
            break;
        }
    }
    
    return {
        distribuicao,
        mbRestante,
        sucesso: mbRestante === 0
    };
}

// Função para atualizar uso de transferências em um cartão
function updateSimCardUsage(cartaoId) {
    for (const telefone of Object.values(SIM_CARDS_CONFIG)) {
        for (const cartao of telefone.cartoes) {
            if (cartao.id === cartaoId) {
                
                // Inicializa se não existir
                if (!cartao.transferenciasUsadas) {
                    cartao.transferenciasUsadas = 0;
                }

                // Incrementa uso
                cartao.transferenciasUsadas += 1;
                cartao.ultimoUso = new Date();

                // Desativar cartão se atingiu limite
                if (cartao.transferenciasUsadas >= cartao.limiteTransferencias) {
                    cartao.ativo = false;
                    console.log(`⚠️ Cartão ${cartao.nome} atingiu limite de ${cartao.limiteTransferencias} transferências`);
                }

                console.log(`📊 Cartão ${cartao.nome}: ${cartao.transferenciasUsadas}/${cartao.limiteTransferencias} usadas`);
                return;
            }
        }
    }
}

// Definir constante de transferências máximas por cartão
const MAX_TRANSFERENCIAS_POR_CARTAO = 10;

// Contador global de transferências do cartão atual
let transferenciasCartaoAtual = 0;

async function sendMBWithCircularDistribution(numero, megas) {
    try {
        console.log(`🔄 Iniciando envio de ${megas}MB para ${numero}`);
        console.log(`🎯 Cartão atual na ordem circular: ${indiceCircularAtual + 1}/${ORDEM_CIRCULAR.length} (Transferências feitas: ${transferenciasCartaoAtual}/${MAX_TRANSFERENCIAS_POR_CARTAO})`);

        // Tentar primeiro com um cartão só
        const melhorCartao = getNextAvailableCard(megas);

        if (melhorCartao) {
            console.log(`📱 Usando cartão único: ${melhorCartao.nome}`);

            const resultado = await sendMBViaMacroDroid(numero, megas, melhorCartao.id);

            if (resultado.sucesso) {
                updateSimCardUsage(melhorCartao.id, megas);

                // Incrementar contador de transferências
                transferenciasCartaoAtual++;

                // Se atingiu o máximo, passar para o próximo cartão na ordem circular
                if (transferenciasCartaoAtual >= MAX_TRANSFERENCIAS_POR_CARTAO) {
                    indiceCircularAtual = (indiceCircularAtual + 1) % ORDEM_CIRCULAR.length;
                    transferenciasCartaoAtual = 0;
                    console.log(`⏭️ Mudando para próximo cartão na ordem circular: ${indiceCircularAtual + 1}/${ORDEM_CIRCULAR.length}`);
                }

                return resultado;
            } else {
                console.log(`❌ Falha no cartão único, tentando distribuição...`);
            }
        }

        // Distribuição entre múltiplos cartões
        const distribuicao = distributeMB(megas);

        if (!distribuicao.sucesso) {
            throw new Error(`❌ MB insuficiente disponível. Necessário: ${megas}MB, Disponível: ${megas - distribuicao.mbRestante}MB`);
        }

        console.log(`🔄 Distribuindo ${megas}MB entre ${distribuicao.distribuicao.length} cartões:`);

        const resultados = [];
        let mbEnviados = 0;

        for (const item of distribuicao.distribuicao) {
            console.log(`📤 Enviando ${item.mbEnviar}MB via ${item.cartaoNome}`);

            const resultado = await sendMBViaMacroDroid(numero, item.mbEnviar, item.cartaoId);

            if (resultado.sucesso) {
                updateSimCardUsage(item.cartaoId, item.mbEnviar);
                mbEnviados += item.mbEnviar;
                resultados.push({
                    cartao: item.cartaoNome,
                    mb: item.mbEnviar,
                    sucesso: true
                });
            } else {
                resultados.push({
                    cartao: item.cartaoNome,
                    mb: item.mbEnviar,
                    sucesso: false,
                    erro: resultado.erro
                });
            }

            // Delay entre envios
            await sleep(2000);
        }

        const mbSucesso = resultados.filter(r => r.sucesso).reduce((sum, r) => sum + r.mb, 0);
        const mbFalha = megas - mbSucesso;

        return {
            sucesso: mbSucesso > 0,
            mbTotal: megas,
            mbEnviados: mbSucesso,
            mbFalha: mbFalha,
            distribuicao: resultados,
            mensagem: mbFalha > 0 ?
                `⚠️ Enviado ${mbSucesso}MB de ${megas}MB. ${mbFalha}MB falharam.` :
                `✅ Todos os ${megas}MB enviados com sucesso!`
        };

    } catch (error) {
        console.error('❌ Erro ao enviar MB:', error);
        return {
            sucesso: false,
            erro: error.message
        };
    }
}


// Função para enviar MB via MacroDroid
async function sendMBViaMacroDroid(numero, megas, cartaoId) {
    try {
        console.log(`📤 Enviando ${megas}MB para ${numero} via ${cartaoId}`);
        
        // Determinar qual telefone usar baseado no cartãoId
        let webhookUrl = '';
        let telefoneNome = '';
        
        if (cartaoId.startsWith('sim1_')) {
            webhookUrl = SIM_CARDS_CONFIG.telefone1.webhook;
            telefoneNome = SIM_CARDS_CONFIG.telefone1.nome;
        } else if (cartaoId.startsWith('sim2_')) {
            webhookUrl = SIM_CARDS_CONFIG.telefone2.webhook;
            telefoneNome = SIM_CARDS_CONFIG.telefone2.nome;
        } else {
            throw new Error(`Cartão ID inválido: ${cartaoId}`);
        }
        
        console.log(`📱 Usando webhook do ${telefoneNome}: ${webhookUrl}`);
        
        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                numero: numero,
                megas: megas.toString(),
                cartaoId: cartaoId,
                telefone: telefoneNome,
                timestamp: new Date().toISOString()
            })
        });
        
        if (response.ok) {
            console.log(`✅ MB enviados com sucesso via ${cartaoId} (${telefoneNome})`);
            return { sucesso: true };
        } else {
            console.log(`❌ Falha ao enviar MB via ${cartaoId} (${telefoneNome})`);
            return { sucesso: false, erro: `HTTP ${response.status}` };
        }
        
    } catch (error) {
        console.error(`❌ Erro ao enviar MB via ${cartaoId}:`, error);
        return { sucesso: false, erro: error.message };
    }
}

// Índice linear (reta) dos cartões
let indiceAtual = 0;

// Função para pegar o próximo cartão disponível em linha reta
function getNextCard() {
    if (indiceAtual >= TODOS_OS_CARTOES.length) {
        console.log("🚫 Todos os cartões já atingiram o limite.");
        return null;
    }

    const cartao = TODOS_OS_CARTOES[indiceAtual];

    if (cartao.transferenciasUsadas >= cartao.limiteTransferencias) {
        indiceAtual++; // avança para o próximo cartão
        return getNextCard(); // tenta novamente
    }

    return cartao;
}
// Função para mostrar status dos cartões
function getSimCardsStatus() {
    let status = "📊 *Status dos Cartões SIM*\n\n";

    for (const telefone of Object.values(SIM_CARDS_CONFIG)) {
        status += `📱 *${telefone.nome}*\n`;
        status += `🔗 Webhook: ${telefone.webhook}\n`;
        status += "━━━━━━━━━━━━━━━━━━━━━\n";

        let cartaoAtivoEncontrado = false; // marca ⭐ no primeiro cartão com transferências restantes

        for (const cartao of telefone.cartoes) {
            const restantes = cartao.limiteTransferencias - cartao.transferenciasUsadas;
            const percentual = ((cartao.transferenciasUsadas / cartao.limiteTransferencias) * 100).toFixed(0);

            // ⭐ indica o cartão que está ativo no momento (primeiro com transferências restantes)
            const estrela = (!cartaoAtivoEncontrado && cartao.transferenciasUsadas < cartao.limiteTransferencias) ? "⭐" : "";
            if (estrela) cartaoAtivoEncontrado = true;

            status += `${cartao.ativo ? "🟢" : "🔴"} ${cartao.nome} ${estrela}\n`;
            status += `   📊 ${cartao.transferenciasUsadas}/${cartao.limiteTransferencias} Transferências (${percentual}%)\n`;
            status += `   💾 Restantes: ${restantes}\n`;
            status += "─────────────────────\n";
        }

        status += "\n"; // espaço entre telefones
    }

    return status;
}


// Função para resetar todos os cartões
function resetAllCards() {
    indiceCircularAtual = 0; // Volta ao primeiro cartão
    
    for (const telefone of Object.values(SIM_CARDS_CONFIG)) {
        for (const cartao of telefone.cartoes) {
            cartao.mbUsado = 0;
            cartao.ativo = true;
            cartao.ultimoUso = null;
        }
    }
    
    console.log('✅ Todos os cartões SIM foram resetados!');
    console.log('🔄 Ordem circular reiniciada no primeiro cartão');
}

// Função para limpar a sessão
function clearSession() {
    try {
        if (fs.existsSync('./auth_info')) {
            fs.rmSync('./auth_info', { recursive: true, force: true });
        }
        fs.mkdirSync('./auth_info', { recursive: true });
        console.log('Sessão limpa com sucesso');
    } catch (error) {
        console.error('Erro ao limpar sessão:', error);
    }
}

// Função para criptografar API Key usando RSA (conforme documentação M-Pesa)
function encryptApiKey(apiKey, publicKey) {
    try {
        // Converter a chave pública para formato PEM
        const pemKey = `-----BEGIN PUBLIC KEY-----\n${publicKey}\n-----END PUBLIC KEY-----`;
        
        // Criar instância da chave pública RSA
        const keyFactory = crypto.createPublicKey({
            key: pemKey,
            format: 'pem',
            type: 'pkcs1'
        });
        
        // Criptografar a API Key
        const encrypted = crypto.publicEncrypt(
            {
                key: keyFactory,
                padding: crypto.constants.RSA_PKCS1_PADDING
            },
            Buffer.from(apiKey, 'utf8')
        );
        
        // Retornar como Base64
        return encrypted.toString('base64');
    } catch (error) {
        console.error('❌ Erro ao criptografar API Key:', error);
        throw new Error('Falha na criptografia RSA');
    }
}

// Função para obter token de acesso M-Pesa usando autenticação RSA
async function getMpesaAccessToken() {
    try {
        // Criptografar a API Key usando a Public Key
        const encryptedApiKey = encryptApiKey(MPESA_CONFIG.apiKey, MPESA_CONFIG.publicKey);
        
        console.log('🔐 API Key criptografada com sucesso');
        
        const response = await axios.post(`${MPESA_CONFIG.baseURL}/oauth/v1/generate?grant_type=client_credentials`, {}, {
            headers: {
                'Authorization': `Bearer ${encryptedApiKey}`,
                'Content-Type': 'application/json'
            },
            timeout: MPESA_CONFIG.timeout || 30000
        });
        
        console.log('🔑 Token response:', response.data);
        return response.data.access_token;
    } catch (error) {
        console.error('❌ Erro ao obter token M-Pesa:', error.response?.data || error.message);
        console.error('🔍 Detalhes do erro:', {
            status: error.response?.status,
            statusText: error.response?.statusText,
            url: error.config?.url
        });
        throw new Error('Falha ao autenticar com M-Pesa');
    }
}

// Função para gerar timestamp no formato M-Pesa
function generateTimestamp() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hour = String(now.getHours()).padStart(2, '0');
    const minute = String(now.getMinutes()).padStart(2, '0');
    const second = String(now.getSeconds()).padStart(2, '0');
    
    return `${year}${month}${day}${hour}${minute}${second}`;
}

// Função para gerar senha M-Pesa
function generateMpesaPassword() {
    const timestamp = generateTimestamp();
    const password = Buffer.from(`${MPESA_CONFIG.businessShortCode}${MPESA_CONFIG.passkey}${timestamp}`).toString('base64');
    return { password, timestamp };
}

// Função para processar transferência M-Pesa
async function processMpesaTransfer(amount, phoneNumber, senderId) {
    try {
        console.log(`🔄 Iniciando transferência M-Pesa: ${amount}MT para ${phoneNumber}`);
        
        // Obter token de acesso
        const accessToken = await getMpesaAccessToken();
        console.log('✅ Token M-Pesa obtido com sucesso');
        
        // Gerar senha e timestamp
        const { password, timestamp } = generateMpesaPassword();
        
        // Formatar número do telefone (remover código do país se necessário)
        let formattedPhone = phoneNumber.replace(/^258/, '').replace(/^0/, '');
        if (!formattedPhone.startsWith('258')) {
            formattedPhone = `258${formattedPhone}`;
        }
        
        // Preparar payload da requisição
        const payload = {
            BusinessShortCode: MPESA_CONFIG.businessShortCode,
            Password: password,
            Timestamp: timestamp,
            TransactionType: "CustomerPayBillOnline",
            Amount: amount,
            PartyA: formattedPhone,
            PartyB: MPESA_CONFIG.businessShortCode,
            PhoneNumber: formattedPhone,
            CallBackURL: `${MPESA_CONFIG.callbackURL || 'https://your-domain.com/mpesa/callback'}`,
            AccountReference: `TC_${senderId}_${Date.now()}`,
            TransactionDesc: `Transferência de ${amount}MT`
        };
        
        console.log('📤 Enviando requisição M-Pesa:', {
            amount,
            phoneNumber: formattedPhone,
            businessCode: MPESA_CONFIG.businessShortCode,
            timestamp
        });
        
        // Fazer requisição para API M-Pesa
        const response = await axios.post(`${MPESA_CONFIG.baseURL}/mpesa/c2b/v1/simulate`, payload, {
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            timeout: MPESA_CONFIG.timeout || 30000
        });
        
        console.log('✅ Resposta M-Pesa recebida:', response.data);
        
        return {
            success: true,
            data: response.data,
            transactionId: response.data.CheckoutRequestID,
            amount,
            phoneNumber: formattedPhone
        };
        
    } catch (error) {
        console.error('❌ Erro na transferência M-Pesa:', error.response?.data || error.message);
        
        return {
            success: false,
            error: error.response?.data?.errorMessage || error.message,
            code: error.response?.data?.errorCode || 'UNKNOWN_ERROR'
        };
    }
}

// Função para validar comando TC
function validateTCCommand(text) {
    const tcPattern = /^TC\s+(\d+(?:\.\d{1,2})?)\s+(\d{9,12})$/i;
    const match = text.match(tcPattern);
    
    if (!match) {
        return { valid: false, error: 'Formato inválido. Use: TC [valor] [número]' };
    }
    
    const amount = parseFloat(match[1]);
    const phoneNumber = match[2];
    
    // Validações
    if (amount < 1 || amount > 50000) {
        return { valid: false, error: 'Valor deve estar entre 1MT e 50.000MT' };
    }
    
    if (phoneNumber.length < 9 || phoneNumber.length > 12) {
        return { valid: false, error: 'Número de telefone inválido' };
    }
    
    return {
        valid: true,
        amount,
        phoneNumber
    };
}

// Função para buscar cliente pelo código no Firestore
async function buscarClientePorCodigo(codigo) {
    try {
        const snapshot = await db.collection('Clientes').where('Numero', '==', codigo).limit(1).get();
        if (snapshot.empty) {
            return null;
        }
        // Retorna o primeiro documento encontrado
        return snapshot.docs[0].data();
    } catch (error) {
        console.error('Erro ao buscar cliente por código:', error);
        throw error;
    }
}

// Função utilitária para delay
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Ler JIDs do arquivo Clientes.txt
function normalizeToJid(rawLine) {
    if (!rawLine) return null;
    const digits = String(rawLine).replace(/[^0-9]/g, '');
    if (!digits) return null;

    let number = digits;
    // Se começar com 258 (Moçambique) ou 244 (Angola), mantemos
    if (number.startsWith('258') || number.startsWith('244')) {
        // ok
    } else if (number.startsWith('0')) {
        // remove 0 inicial e assume Moçambique por padrão
        number = '258' + number.replace(/^0+/, '');
    } else if (number.length === 9) {
        // número local sem código do país: assumir Moçambique
        number = '258' + number;
    }

    if (number.length < 9) return null;
    return `${number}@s.whatsapp.net`;
}

function readClientJidsFromFile(filePath = './Clientes.txt') {
    try {
        if (!fs.existsSync(filePath)) {
            console.log(`⚠️ Arquivo não encontrado: ${filePath}`);
            return [];
        }
        const raw = fs.readFileSync(filePath, 'utf8');
        const jids = raw
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(l => l.length > 0)
            .map(normalizeToJid)
            .filter(Boolean);
        // remover duplicados preservando ordem
        const seen = new Set();
        const unique = [];
        for (const j of jids) {
            if (!seen.has(j)) { seen.add(j); unique.push(j); }
        }
        return unique;
    } catch (err) {
        console.error('❌ Erro ao ler Clientes.txt:', err);
        return [];
    }
}

// Enviar mensagem para vários JIDs com pausa de 2 minutos
async function sendBulkMessage(sock, jids, message) {
    const delayMs = 2 * 60 * 1000; // 2 minutos
    let sent = 0;
    for (const jid of jids) {
        try {
            const startedAt = new Date();
            console.log(`📤 [${startedAt.toLocaleString()}] Enviando para ${jid} ...`);
            await sock.sendMessage(jid, { text: message });
            // Para mensagens de saída, NÃO gravamos nome (evita gravar o nosso nome)
            try {
                if (global.presenceScheduler) {
                    global.presenceScheduler.onActivity(jid, '');
                    console.log(`📝 Atividade registrada (saída) para ${jid}`);
                }
            } catch {}
            sent++;
            const doneAt = new Date();
            console.log(`✅ [${doneAt.toLocaleString()}] Enviado (${sent}/${jids.length}) -> ${jid}`);
        } catch (err) {
            const failedAt = new Date();
            console.error(`❌ [${failedAt.toLocaleString()}] Falha ao enviar para ${jid}:`, err?.message || err);
        }
        if (jid !== jids[jids.length - 1]) {
            console.log(`⏳ Aguardando 2 minutos antes do próximo envio...`);
            await sleep(delayMs);
        }
    }
    return sent;
}

// ===== Sistema de lembretes automáticos (2-3 dias) =====
const PRESENCE_STORE_PATH = './presenceStore.json';

function loadPresenceStore() {
    try {
        if (fs.existsSync(PRESENCE_STORE_PATH)) {
            return JSON.parse(fs.readFileSync(PRESENCE_STORE_PATH, 'utf8')) || {};
        }
    } catch (err) {
        console.error('❌ Erro ao ler presenceStore.json:', err);
    }
    return {};
}

function savePresenceStore(store) {
    try {
        fs.writeFileSync(PRESENCE_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    } catch (err) {
        console.error('❌ Erro ao salvar presenceStore.json:', err);
    }
}

function randomDays(minDays = 2, maxDays = 3) {
    const minMs = minDays * 24 * 60 * 60 * 1000;
    const maxMs = maxDays * 24 * 60 * 60 * 1000;
    const delta = maxMs - minMs;
    return minMs + Math.floor(Math.random() * (delta + 1));
}

function scheduleNextGreetFrom(nowMs) {
    return nowMs + randomDays(2, 3);
}

function upsertContact(store, jid, name) {
    if (!jid || !jid.includes('@')) return;
    if (!store[jid]) {
        store[jid] = { name: name || '', lastActivityAt: 0, lastGreetedAt: 0, nextGreetAt: 0 };
    } else if (name && !store[jid].name) {
        store[jid].name = name;
    }
}

function recordContactActivity(store, jid, name) {
    if (!jid || !jid.includes('@')) return;
    const now = Date.now();
    upsertContact(store, jid, name);
    store[jid].lastActivityAt = now;
    // Se havia um cumprimento agendado no futuro, reagendar para mais adiante (2-3 dias)
    store[jid].nextGreetAt = scheduleNextGreetFrom(now);
}

function getGreetingForNow() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return 'Bom dia';
    if (hour >= 12 && hour < 18) return 'Boa tarde';
    return 'Boa noite';
}

function buildGreetingMessage(name) {
    const base = getGreetingForNow();
    const n = (name || '').toString().trim();
    const lower = base.toLowerCase();
    const templates = [
        `${base}, ${n}!`,
        `${n} ${lower}!`,
        `${base} ${n}`,
        `Olá ${n}`,
        `Oi ${n}`,
        `${n}, tudo bem? ${base}!`
    ].filter(t => n ? true : !t.includes('${n}'));
    // fallback quando não há nome
    if (!n) {
        templates.push(`${base}!`);
        templates.push(`Olá!`);
    }
    const index = Math.floor(Math.random() * templates.length);
    return templates[index];
}

function shouldSendGreeting(entry) {
    if (!entry) return false;
    const now = Date.now();
    if (!entry.nextGreetAt) return false;
    return now >= entry.nextGreetAt;
}

function seedStoreWithClients(store) {
    const jids = readClientJidsFromFile('./Clientes.txt');
    for (const jid of jids) {
        upsertContact(store, jid);
    }
}

function startReminderScheduler(sock) {
    const store = loadPresenceStore();
    seedStoreWithClients(store);
    savePresenceStore(store);

    // Verificação a cada 30 minutos
    const intervalMs = 30 * 60 * 1000;
    setInterval(async () => {
        try {
            const nowStr = new Date().toLocaleString('pt-MZ');
            console.log(`⏰ [${nowStr}] Verificando contatos para lembretes...`);

            // lista de JIDs devidos
            const due = Object.entries(store)
                .filter(([, entry]) => shouldSendGreeting(entry))
                .map(([jid]) => jid);

            // enviar com intervalo de 2 minutos entre cada para evitar spam
            for (let i = 0; i < due.length; i++) {
                const jid = due[i];
                const entry = store[jid];
                try {
                    const text = buildGreetingMessage(entry?.name);
                    await sock.sendMessage(jid, { text });
                    const nowMs = Date.now();
                    entry.lastGreetedAt = nowMs;
                    entry.nextGreetAt = scheduleNextGreetFrom(nowMs);
                    console.log(`✅ Lembrete enviado para ${jid}: ${text}`);
                } catch (err) {
                    console.error(`❌ Falha ao enviar lembrete para ${jid}:`, err?.message || err);
                }
                if (i < due.length - 1) {
                    console.log('⏳ Aguardando 2 minutos antes do próximo lembrete...');
                    await sleep(2 * 60 * 1000);
                }
            }
            savePresenceStore(store);
        } catch (err) {
            console.error('❌ Erro no agendador de lembretes:', err);
        }
    }, intervalMs);

    // Expor método para registrar atividade ao receber mensagens
    return {
        onActivity(jid, name) {
            recordContactActivity(store, jid, name);
            savePresenceStore(store);
            try {
                const entry = store[jid];
                dbpg.upsertContact({
                    jid,
                    name: entry?.name || name || null,
                    lastActivityAt: entry?.lastActivityAt,
                    lastGreetedAt: entry?.lastGreetedAt,
                    nextGreetAt: entry?.nextGreetAt
                }).catch(() => {});
            } catch {}
        }
    };
}

async function startBot() {
    try {
        console.log('Iniciando bot...');
        try {
            await dbpg.init();
            console.log('✅ PostgreSQL inicializado.');
        } catch (err) {
            console.error('⚠️ Falha ao inicializar PostgreSQL:', err?.message || err);
        }
        
        // Obter versão mais recente do Baileys
        const { version, isLatest } = await fetchLatestBaileysVersion();
        console.log(`Usando Baileys v${version.join('.')}, isLatest: ${isLatest}`);
        
        const { state, saveCreds } = await useMultiFileAuthState('auth_info');
        
        const sock = makeWASocket({
            version,
            auth: state,
            // printQRInTerminal foi depreciado; usamos connection.update para exibir o QR
            logger: P({ level: 'silent' }),
            browser: ['AMSync Bot', 'Chrome', '1.0.0'],
            
            // Configurações de conexão otimizadas
            connectTimeoutMs: 60000,
            qrTimeout: 40000,
            defaultQueryTimeoutMs: 60000,
            keepAliveIntervalMs: 25000,
            
            // Configurações de sessão
            emitOwnEvents: true,
            markOnlineOnConnect: true,
            syncFullHistory: false,
            mobile: false,
            
            // Configurações de mensagens
            maxCachedMessages: 50,
            retryRequestDelayMs: 250,
            
            // Configurações de transação
            transactionOpts: { 
                delayCommitMs: 100,
                maxCommitRetries: 10
            },
            
            // Configurações de presença
            shouldIgnoreJid: jid => jid.includes('@broadcast'),
            
            // Configurações de mensagens
            getMessage: async () => {
                return {
                    conversation: 'Bot iniciado'
                }
            }
        });

        // Armazenamento em memória para contatos (usado para obter nomes)
        try {
            const contactStore = makeInMemoryStore({ logger: P({ level: 'silent' }) });
            contactStore.bind(sock.ev);
            global.contactStore = contactStore;
        } catch (err) {
            console.log('⚠️ Não foi possível iniciar o contact store (nomes).');
        }

        // Gerenciamento de conexão robusto
        sock.ev.on('connection.update', async (update) => {
            const { connection, lastDisconnect, qr, isNewLogin } = update;
            
            console.log('Status da conexão:', {
                connection,
                qr: qr ? 'QR Code gerado' : 'Sem QR',
                isNewLogin,
                receivedPendingNotifications: update.receivedPendingNotifications
            });

            // Exibir QR Code no terminal quando disponível
            if (qr) {
                console.log('📷 Escaneie o QR Code abaixo para conectar:');
                try {
                    qrcode.generate(qr, { small: true });
                } catch (err) {
                    console.error('❌ Erro ao gerar QR Code no terminal:', err);
                }
            }

            if (connection === 'close') {
                const error = lastDisconnect?.error;
                const shouldReconnect = error?.output?.statusCode !== DisconnectReason.loggedOut;
                
                console.log('Conexão fechada:', {
                    reason: error?.message || 'Erro desconhecido',
                    statusCode: error?.output?.statusCode,
                    shouldReconnect
                });

                if (shouldReconnect && retryCount < maxRetries) {
                    retryCount++;
                    console.log(`Tentativa de reconexão ${retryCount}/${maxRetries}`);
                    setTimeout(startBot, 5000);
                } else if (retryCount >= maxRetries) {
                    console.log('Máximo de tentativas atingido. Reiniciando bot...');
                    retryCount = 0;
                    setTimeout(startBot, 10000);
                } else {
                    console.log('Logout detectado. Limpando sessão...');
                    clearSession();
                    setTimeout(startBot, 5000);
                }
            } else if (connection === 'open') {
                console.log('✅ Conexão estabelecida com sucesso!');
                retryCount = 0;
                
                // Ativar bot automaticamente
                isBotActive = true;
                console.log('🤖 Bot ativado automaticamente!');
                
                // Salvar credenciais imediatamente
                try {
                    await saveCreds();
                    console.log('💾 Sessão salva com sucesso!');
                } catch (error) {
                    console.error('Erro ao salvar sessão:', error);
                }
                
                // Enviar mensagem de teste para verificar se está funcionando
                try {
                    await sock.sendPresenceUpdate('composing');
                    console.log('📱 Bot está online e pronto para uso!');
                } catch (error) {
                    console.error('Erro ao definir presença:', error);
                }

                // Iniciar agendador automático de lembretes ao conectar
                try {
                    global.presenceScheduler = startReminderScheduler(sock);
                    console.log('🕒 Agendador de lembretes iniciado (2-3 dias de inatividade).');
                } catch (err) {
                    console.error('❌ Erro ao iniciar agendador de lembretes:', err);
                }
            }
        });

        // Salvar credenciais sempre que houver atualização
        sock.ev.on('creds.update', async () => {
            try {
                await saveCreds();
                console.log('💾 Credenciais atualizadas e salvas');
            } catch (error) {
                console.error('Erro ao salvar credenciais:', error);
            }
        });

        // Handler de mensagens otimizado
        sock.ev.on('messages.upsert', async ({ messages, type }) => {
            try {
                if (type !== 'notify') return;
                
                const m = messages[0];
                if (!m.message) return;

                const messageType = Object.keys(m.message)[0];
                const messageContent = m.message[messageType];
                const sender = m.key.remoteJid;
                const realSender = m.key.participant || sender;

                // Registrar atividade do remetente para lembretes
                try {
                    const isFromMe = m.key && m.key.fromMe === true;
                    if (!isFromMe && global.presenceScheduler && realSender) {
                        let name = (m.pushName || m.senderName || '').toString().trim();
                        try {
                            const storeName = global.contactStore?.contacts?.[realSender]?.name || global.contactStore?.contacts?.[realSender]?.notify;
                            if (!name && storeName) name = storeName;
                        } catch {}
                        global.presenceScheduler.onActivity(realSender, name);
                        console.log(`📝 Atividade registrada (entrada) de ${realSender}${name ? ' (' + name + ')' : ''}`);
                    }
                } catch {}

                // Processar apenas mensagens de conversa
                if (messageType === 'conversation') {
                    const text = messageContent.toLowerCase().trim();
                    
                    console.log('📨 Mensagem recebida:', {
                        texto: text,
                        de: sender,
                        remetente: realSender,
                        tipo: sender.endsWith('@g.us') ? 'grupo' : 'privado'
                    });

                    // Responder ping sempre
                    if (text === 'ping') {
                        console.log('🏓 Respondendo pong para:', sender);
                        await sleep(1000); // Delay para evitar rate limit
                        await sock.sendMessage(sender, { text: 'pong' });
                        return;
                    }

                    // Número do administrador (seu WhatsApp)
const ADMIN_PRINCIPAL = '258857745146@s.whatsapp.net';

// Responder ENVIAR sempre e mandar no privado do admin
if (text === 'ENVIAR') {
    console.log('📩 Comando ENVIAR detectado no grupo. Enviando para o admin...');
    await sleep(1000); // Delay para evitar rate limit
    await sock.sendMessage(ADMIN_PRINCIPAL, { text: `🔔 Comando ENVIAR recebido do número: ${sender}` });
    return;
}


                    // Comando TC - Transferência M-Pesa
                    if (text.startsWith('tc ')) {
                        console.log('💰 Comando TC detectado:', text);
                        
                        // Validar comando
                        const validation = validateTCCommand(text);
                        if (!validation.valid) {
                            await sleep(1000);
                            await sock.sendMessage(sender, { 
                                text: `❌ ${validation.error}\n\n💡 Exemplo correto: TC 500 841006962` 
                            });
                            return;
                        }
                        
                        // Enviar confirmação de processamento
                        await sleep(1000);
                        await sock.sendMessage(sender, { 
                            text: `⏳ Processando transferência M-Pesa...\n\n💰 Valor: ${validation.amount}MT\n📱 Número: ${validation.phoneNumber}` 
                        });
                        
                        // Processar transferência
                        const result = await processMpesaTransfer(validation.amount, validation.phoneNumber, realSender);
                        
                        if (result.success) {
                            const successMsg = `✅ *Transferência M-Pesa Processada!*\n\n` +
                                             `💰 Valor: ${result.amount}MT\n` +
                                             `📱 Número: ${result.phoneNumber}\n` +
                                             `🆔 ID: ${result.transactionId}\n\n` +
                                             `📋 Status: Aguardando confirmação\n` +
                                             `⏰ Timestamp: ${new Date().toLocaleString('pt-MZ')}\n\n` +
                                             `💡 Você receberá uma notificação quando a transferência for confirmada.`;
                            
                            await sleep(1000);
                            await sock.sendMessage(sender, { text: successMsg });
                        } else {
                            const errorMsg = `❌ *Erro na Transferência M-Pesa*\n\n` +
                                           `💰 Valor: ${validation.amount}MT\n` +
                                           `📱 Número: ${validation.phoneNumber}\n` +
                                           `🚫 Erro: ${result.error}\n` +
                                           `🔢 Código: ${result.code}\n\n` +
                                           `💡 Verifique:\n` +
                                           `• Se o número está correto\n` +
                                           `• Se o valor é válido\n` +
                                           `• Se o M-Pesa está ativo`;
                            
                            await sleep(1000);
                            await sock.sendMessage(sender, { text: errorMsg });
                        }
                        return;
                    }

                    // Comandos do admin
                    if (realSender === ADMIN_PRINCIPAL && text.startsWith('!')) {
                        console.log('👑 Comando admin detectado:', text);
                        // Aqui você pode adicionar os comandos admin
                        await sleep(1000);
                        await sock.sendMessage(sender, { text: 'Comando admin em desenvolvimento...' });
                        return;
                    }

                    // Comando de ativação
                    if (text === '.ativarbot') {
                        isBotActive = true;
                        await sleep(1000);
                        await sock.sendMessage(sender, { text: '✅ Bot ativado!' });
                        return;
                    }
                         // Comando de pacote illimitado
                    if (text === 'i') {
                        isBotActive = true;
                        await sleep(10);
                        await sock.sendMessage(sender, { text: '📞 *TOP TUDO VODACOM*:\n✅ 450MT — Ilimitado + 11GB + 10min Roaming\n✅ 550MT — Ilimitado + 15GB + 10min Roaming\n✅ 700MT — Ilimitado + 20GB + 10min Roaming\n✅ 1150MT — Ilimitado + 38GB + 10min Roaming\n✅ 2300MT — Ilimitado + 100GB + 10min Roaming\n━━━━━━━━━━━━━━━━━━━━━\n*📞 *TOP TUDO MOVITEL*:\n━━━━━━━━━━━━━━━━━━━━━\n✅ 475MT — Ilimitado + 9.9GB + 12min Roaming\n✅ 920MT — Ilimitado + 20GB + 30min Roaming\n━━━━━━━━━━━━━━━━━━━━━\n💳 *FORMAS DE PAGAMENTO:*\n*━━━━━━━━━━━━━━━━━━━━━*\n📱 *Mpesa:* 857745146 – *Wilson Ofrasio Lemos*\n📱 *Emola:* 863517395 – *Wilson Ofrasio Lemos*\n🏦 *Millennium Bim:* 395208944 – *Saguate Wilson*\n*━━━━━━━━━━━━━━━━━━━━━*' });
                        return;
                    }
                    
                    // Comando de pacotes de ineternet
                    if (text === 'm') {
                        isBotActive = true;
                        await sleep(10);
                        await sock.sendMessage(sender, { text: '📢 *Verifique a tabela atualizada*.\n📊 *TABELA DE MEGAS VODACOM (Atualizado 28/05/2025)*\n━━━━ *Diário* ━━━━━━━━━━━ *Mensais* ━━━━━━━━━━\n💸 *18MT — 1GB          |            🌟175MT — 5GB*\n💸 *36MT — 2GB          |           🌟285MT — 10GB*\n💸 *45MT — 2.5GB       |           🌟385MT — 15GB*\n💸 *54MT — 3GB          |           🌟490MT — 20GB*\n💸 *72MT — 4GB          |           🌟700MT — 30GB*\n💸 *90MT — 5GB          |           🌟1200MT — 52GB*\n💸 *108MT — 6GB        |           🌟1800MT — 100GB*\n💸 *126MT — 7GB*        |            \n💸 *144MT — 8GB*       |            \n💸 *162MT — 9GB*        |            \n💸 *180MT — 10GB*      |            \n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n*Para os pacotes Mensais, o cliente não pode possuir taxas de crédito ativas*.\n━━━━━━━━━━━━━━━━━━━━━\n💳 *FORMAS DE PAGAMENTO:*\n━━━━━━━━━━━━━━━━━━━━━\n📱 *Mpesa:* 857745146 – *Wilson Ofrasio Lemos*\n📱 *Emola:* 863517395 – *Wilson Ofrasio Lemos*\n🏦 *Millennium Bim:* 395208944 – *Saguate Wilson*\n━━━━━━━━━━━━━━━━━━━━━' });
                        return;
                    }
                    
                     // Comando de desativação
                    if (text === 'p') {
                        isBotActive = false;
                        await sleep(10);
                        await sock.sendMessage(sender, { text: '💳 *FORMAS DE PAGAMENTO:*\n*━━━━━━━━━━━━━━━━━━━━━*\n📱 *Mpesa:* 857745146 –  *Wilson Ofrasio Lemos*\n📱 *Emola:* 863517395 –  *Wilson Ofrasio Lemos*\n🏦 *Millennium Bim:* 395208944 –  *Saguate Wilson*\n━━━━━━━━━━━━━━━━━━━━━\n*Após efectuares o pagamento, copia e envia o ID da transferência junto com o número que pretendes receber a internet*.\n📌 Exemplos:\n* *📱M-Pesa:* *Digite chave* `CGM6GT7EPBE` *85XXXXXX6*\n* *📱e-Mola: Digite chave* `PP250722.0942.i78335` *85XXXXXX6*\n⚠ *A confirmação só será feita após o envio do ID e do número.*\n✅ *Após a confirmação do pagamento, os megas serão processados e enviados automaticamente no prazo máximo de 10 segundos.*' });
                        return;
                    } 
                    
                    // Comando de desativação
                    if (text === '!desativarbot') {
                        isBotActive = false;
                        await sleep(1000);
                        await sock.sendMessage(sender, { text: '❌ Bot desativado!' });
                        return;
                    }

                    // Comando de ajuda
                    if (text === '!ajuda') {
                        const ajuda = `*🤖 WIL-PAPY Bot - Comandos*\n\n` +
                                     `*🔧 BÁSICOS:*\n` +
                                     `• ping - Teste de resposta\n` +
                                     `• !ativarbot - Ativar bot\n` +
                                     `• !desativarbot - Desativar bot\n` +
                                     `• !ajuda - Ver esta mensagem\n\n` +
                                     `*💰 M-PESA:*\n` +
                                     `• TC [valor] [número] - Transferência M-Pesa\n` +
                                     `• Exemplo: TC 500 857745146\n\n` +
                                     `*🔍 CONSULTA:*\n` +
                                     `• chave [CODIGO] [NUMERO] - Buscar cliente\n` +
                                     `• Exemplo: chave CGC2GPXIL9U 857745146\n\n` +
                                     `*📊 SIM CARDS:*\n` +
                                     `• !status - Ver status dos cartões SIM\n` +
                                     `• !resetcartoes - Resetar cartões (admin)\n\n` +
                                     `*📊 STATUS:*\n` +
                                     `Bot ativo: ${isBotActive ? '✅' : '❌'}\n` +
                                     `Conexão: ✅ Online`;
                        await sleep(1000);
                        await sock.sendMessage(sender, { text: ajuda });
                        return;
                    }
// Comando para verificar status dos cartões SIM
if (text === '.status') {
    try {
        const status = getSimCardsStatus(); // usa a função acima
        await sleep(1000);
        await sock.sendMessage(sender, { text: status });
    } catch (err) {
        console.error("❌ Erro ao gerar status dos cartões:", err);
        await sock.sendMessage(sender, { text: "⚠️ Erro ao verificar status dos cartões SIM." });
    }
    return;
}

                    // 🔄 Comando para resetar cartões (apenas admin principal)
if (text === '.r') {
    if (realSender === ADMIN_PRINCIPAL) {
        try {
            resetAllCards();
            await sleep(1000);
            await sock.sendMessage(sender, { 
                text: "✅ *Cartões SIM resetados com sucesso!*\n🔄 Ordem circular reiniciada no primeiro cartão." 
            });
        } catch (err) {
            console.error("Erro ao resetar cartões:", err);
            await sock.sendMessage(sender, { 
                text: "⚠️ Ocorreu um erro ao tentar resetar os cartões.\nTenta novamente mais tarde." 
            });
        }
    } else {
        await sock.sendMessage(sender, { 
            text: "⛔ Este comando é restrito apenas ao *Administrador Principal*." 
        });
    }
    return;
}


                       // Outros comandos quando bot ativo
if (isBotActive) {
    if (text.startsWith('!cadastrar')) {
        await sock.sendMessage(sender, { text: '⏳ Comando em desenvolvimento...' });
    } else if (text.startsWith('.')) {
        // Exemplo: .CGC2GPXIL9U 857745146
        const partes = messageContent.trim().split(/\s+/);
        
        // O primeiro elemento já tem o "." + código
        const codigo = partes[0].substring(1); // remove o "."
        const numeroEnviado = partes[1] || '';

        if (!codigo || !numeroEnviado) {
            await sock.sendMessage(sender, { 
                text: '❌ Formato inválido. Use: .<CODIGO> <NUMERO>\nExemplo: .CGC2GPXIL9U 857745146' 
            });
            return;
        }

        // Buscar e marcar como usado de forma atômica
        const snapshot = await db.collection('Clientes').where('Numero', '==', codigo).limit(1).get();
        if (!snapshot.empty) {
            const docRef = snapshot.docs[0].ref;
            let cliente;
            let jaUsado = false;

            await db.runTransaction(async (t) => {
                const doc = await t.get(docRef);
                cliente = doc.data();
                if (cliente.usado) {
                    jaUsado = true;
                } else {
                    t.update(docRef, { usado: true });
                }
            });
                                
                                 if (jaUsado) {
    const dataHoraUso = new Date();
    const dia = String(dataHoraUso.getDate()).padStart(2, '0');
    const mes = String(dataHoraUso.getMonth() + 1).padStart(2, '0');
    const ano = dataHoraUso.getFullYear();
    const horas = String(dataHoraUso.getHours()).padStart(2, '0');
    const minutos = String(dataHoraUso.getMinutes()).padStart(2, '0');

    const dataHoraFormatada = `${dia}/${mes}/${ano} às ${horas}:${minutos}`;

    await sleep(0);
    await sock.sendMessage(sender, {
        text: `⚠️ Olá *${cliente.Cliente || 'Cliente'}*! *O recibo* *${cliente.Numero || codigo}* *já foi utilizado ou aprovado anteriormente*.\n🕓 *Data/Hora do uso:* ${dataHoraFormatada}\n❓ *Em caso de dúvidas, entre em contato com o suporte.*\n📞 +258857745146.`
    });
    return;
}
    
                                let msg = `✅ Olá, *${cliente.Cliente || 'Cliente'}*!\n`;
                                msg += `Recebemos seu pagamento de ${cliente.valor ? cliente.valor + ' MT' : '-'} pela transferência nº *${cliente.Number || '-'}*.\n`;
                                msg += `Seu recibo *${cliente.Numero || '-'}* foi aprovado e você tem direito a *${cliente.megas || '-'} MB*. O pacote será ativado em breve.\n`;
                                msg += `Obrigado por escolher as nossas ofertas! 🚀`;
                                await sleep(0);
                                await sock.sendMessage(sender, { text: msg });
                                // Chamar webhook MacroDroid ao aprovar pela primeira vez
                                try {
                                    console.log(`🔄 Processando envio de ${cliente.megas}MB para ${numeroEnviado}`);
                                    
                                    const resultadoMB = await sendMBWithCircularDistribution(numeroEnviado, parseInt(cliente.megas));
                                    
                                    if (resultadoMB.sucesso) {
    console.log(`✅ *Confirmação de Transferência* ${resultadoMB.mensagem}`);

    // Obter data e hora atuais
    const dataHora = new Date();
    const dia = String(dataHora.getDate()).padStart(2, '0');
    const mes = String(dataHora.getMonth() + 1).padStart(2, '0');
    const ano = dataHora.getFullYear();
    const horas = String(dataHora.getHours()).padStart(2, '0');
    const minutos = String(dataHora.getMinutes()).padStart(2, '0');

    const dataHoraFormatada = `${dia}/${mes}/${ano} às ${horas}:${minutos}`;

    // Enviar confirmação detalhada para o cliente
    let msgConfirmacao = `✅ *Confirmação de Transferência*\n`;
    msgConfirmacao += `📱 *Número:* ${numeroEnviado}\n`;
    msgConfirmacao += `💾 *Quantidade:* *${cliente.megas}MB*\n`;
    msgConfirmacao += `✅ *A Transferência de ${cliente.megas}MB foi concluída com sucesso!*`;
    msgConfirmacao += `📲 *Para o número:* ${numeroEnviado}`;
    msgConfirmacao += ` *Válido por 24 horas.*`;
    msgConfirmacao += `✨ *O futuro é tudo de bom! Vamos?*\n`;
    msgConfirmacao += `🕓 *Data/Hora:* *${dataHoraFormatada}*`;
    // Aqui você pode usar a variável msgConfirmacao para enviar a mensagem ao cliente
                                        
                                        if (resultadoMB.mbFalha > 0) {
                                            msgConfirmacao += `⚠️ Falharam: ${resultadoMB.mbFalha}MB\n`;
                                        }
                                        
                                        if (resultadoMB.distribuicao && resultadoMB.distribuicao.length > 1) {
                                            msgConfirmacao += `\n📋 *Distribuição:*\n`;
                                            resultadoMB.distribuicao.forEach(item => {
                                                const icon = item.sucesso ? "✅" : "❌";
                                                msgConfirmacao += `${icon} ${item.cartao}: ${item.mb}MB\n`;
                                            });
                                        }
                                        
                                        await sleep(9000);
                                        await sock.sendMessage(sender, { text: msgConfirmacao });
                                        
                                    } else {
                                        console.log(`❌ Falha ao enviar MB: ${resultadoMB.erro}`);
                                        
                                        const msgErro = `❌ *Erro ao Enviar MB*\n\n` +
                                                       `📱 Número: ${numeroEnviado}\n` +
                                                       `💾 MB Solicitados: ${cliente.megas}MB\n` +
                                                       `🚫 Erro: ${resultadoMB.erro}\n\n` +
                                                       `💡 Entre em contato com o suporte.`;
                                        
                                        await sleep(1000);
                                        await sock.sendMessage(sender, { text: msgErro });
                                    }
                                    
                                } catch (err) {
                                    console.error('❌ Erro ao processar envio de MB:', err);
                                    
                                    const msgErro = `❌ *Erro no Sistema*\n\n` +
                                                   `📱 Número: ${numeroEnviado}\n` +
                                                   `💾 MB: ${cliente.megas}MB\n` +
                                                   `🚫 Erro: ${err.message}\n\n` +
                                                   `🔄 Tente novamente ou entre em contato.`;
                                    
                                    await sleep(1000);
                                    await sock.sendMessage(sender, { text: msgErro });
                                }
                                return;
                            } else {
                                await sleep(0);
                                await sock.sendMessage(sender, { text: `❌ código *${codigo}* não encontrado.` });
                                return;
                            }
                        }
                    }
                }
            } catch (error) {
                console.error('❌ Erro no handler de mensagens:', error);
            }
        });

        // Handler de presença
        sock.ev.on('presence.update', async (presence) => {
            console.log('👤 Presença atualizada:', presence);
        });

        // Handler de grupos
        sock.ev.on('groups.update', async (updates) => {
            console.log('👥 Grupos atualizados:', updates);
        });

        console.log('🚀 Bot iniciado com sucesso!');
        
    } catch (error) {
        console.error('❌ Erro ao iniciar o bot:', error);
        setTimeout(startBot, 5000);
    }
}

// Iniciar o bot
startBot();

// Tratamento de erros não capturados
process.on('uncaughtException', (error) => {
    console.error('❌ Erro não capturado:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Promise rejeitada não tratada:', reason);
});