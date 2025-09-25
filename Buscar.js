const fs = require('fs');
const path = require('path');
const { db } = require('./firebase-config');

async function fetchPhoneMessageUsageIds() {
    const ids = [];
    const collectionRef = db.collection('phoneMessageUsage');
    const snapshot = await collectionRef.get();

    snapshot.forEach((doc) => {
        if (doc && doc.id) {
            ids.push(doc.id);
        }
    });

    return ids;
}

async function saveIdsToFile(ids, outputFilePath) {
    const uniqueIds = Array.from(new Set(ids)).filter(Boolean);
    const content = uniqueIds.join('\n') + (uniqueIds.length ? '\n' : '');
    fs.writeFileSync(outputFilePath, content, 'utf8');
}

async function main() {
    try {
        console.log('🔎 Buscando IDs da coleção phoneMessageUsage...');
        const ids = await fetchPhoneMessageUsageIds();
        const outputPath = path.resolve(__dirname, 'Clientes.txt');
        await saveIdsToFile(ids, outputPath);
        console.log(`✅ ${ids.length} IDs salvos em: ${outputPath}`);
    } catch (error) {
        console.error('❌ Erro ao buscar/salvar IDs:', error);
        process.exitCode = 1;
    }
}

if (require.main === module) {
    main();
}

module.exports = {
    fetchPhoneMessageUsageIds,
    saveIdsToFile
};


