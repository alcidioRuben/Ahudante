const admin = require('firebase-admin');

// Carrega a chave do serviço de forma resiliente (ENV primeiro, arquivo como fallback)
let serviceAccount;
try {
    if (process.env.SERVICE_ACCOUNT_JSON) {
        serviceAccount = JSON.parse(process.env.SERVICE_ACCOUNT_JSON);
    } else {
        serviceAccount = require('./serviceAccountKey.json');
    }
} catch (err) {
    console.error('❌ Não foi possível carregar service account. Defina SERVICE_ACCOUNT_JSON nas variáveis de ambiente ou inclua serviceAccountKey.json no projeto.');
    throw err;
}

// Inicializa o Firebase Admin somente uma vez
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

module.exports = { admin, db };


