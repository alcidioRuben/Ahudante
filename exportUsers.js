const admin = require("firebase-admin");
const fs = require("fs");

// Carregar chave do Firebase
const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const auth = admin.auth();

async function exportEmails() {
  let nextPageToken;
  let emails = [];

  do {
    const listUsersResult = await auth.listUsers(1000, nextPageToken);
    listUsersResult.users.forEach((userRecord) => {
      if (userRecord.email) {
        emails.push(userRecord.email);
      }
    });
    nextPageToken = listUsersResult.pageToken;
  } while (nextPageToken);

  // Salvar só os e-mails em um CSV
  fs.writeFileSync("firebase_emails.csv", emails.join("\n"));
  console.log("Exportação concluída! Arquivo: firebase_emails.csv");
}

exportEmails().catch(console.error);
