const admin = require('firebase-admin');

// Carrega a chave do serviço
const serviceAccount = require('./serviceAccountKey.json');

// Inicializa o Firebase Admin somente uma vez
if (!admin.apps.length) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
}

const db = admin.firestore();

module.exports = { admin, db };


