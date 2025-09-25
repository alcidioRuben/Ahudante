const nodemailer = require("nodemailer");
const fs = require("fs");

// ======================
// CONFIGURAÇÕES
// ======================
const remetente = "alcidioruben525@gmail.com";
const senha = "vfpi tgrx hafa drgc"; // app password do Gmail

// transportador SMTP (Gmail)
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: remetente,
    pass: senha
  }
});

// assunto e conteúdo HTML
const assunto = "Convite para baixar o AMSync Ads";
const mensagemHTML = `
  <span style="display:none; font-size:0; line-height:0; max-height:0; max-width:0; opacity:0; overflow:hidden;">Convite: conheça o AMSync Ads e automatize sua comunicação no WhatsApp.</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000; padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px; max-width:600px; background:#000000; border:1px solid #333333; border-radius:10px; overflow:hidden; box-shadow:0 1px 2px rgba(0,0,0,0.3); font-family: Arial, Helvetica, sans-serif; color:#ffffff;">
          <tr>
            <td align="center" style="padding:28px 24px 8px 24px;">
              <!-- Logo em formato circular -->
              <div style="margin-bottom:16px;">
                <img src="https://drive.google.com/uc?export=view&id=18AbKEFy5jYbsHL6zwXnFeZzvUK-wJDQu" alt="AMSync Logo" width="100" height="100" style="border-radius:50%; border:4px solid #1a73e8; box-shadow:0 6px 12px rgba(0,0,0,0.15); padding:3px; background-color:#000000;">
              </div>
              <div style="font-size:24px; color:#ffffff; font-weight:700; letter-spacing:0.5px; text-shadow:0 1px 2px rgba(0,0,0,0.2); padding:5px 15px; margin-bottom:5px;">AMSync Ads</div>
              <div style="font-size:14px; color:#cccccc; font-style:italic; margin-top:5px;">Automatize sua comunicação no WhatsApp</div>
            </td>
          </tr>
          <tr>
            <td style="padding:0 24px 8px 24px;">
              <div style="height:1px; background:#333333; width:100%;"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 24px 0 24px;">
              <p style="margin:0 0 12px 0; font-size:22px; line-height:1.4; font-weight:700; color:#ffffff;">Convite para experimentar o AMSync Ads</p>
              <p style="margin:0 0 16px 0; font-size:15px; line-height:1.7; color:#cccccc;">
                Olá,<br>
                Temos o prazer de apresentar o <b style="color:#ffffff;">AMSync Ads</b>, um assistente inteligente que automatiza a comunicação no WhatsApp e ajuda você a potencializar seus resultados.
              </p>
              <!-- Imagem do chatbot -->
              <div style="text-align:center; margin:20px 0;">
                <img src="https://drive.google.com/uc?export=view&id=10-GRe4xz7a33aJyZ6fKTwSuJl8eJDMZ3" alt="AMSync Chatbot" width="200" style="max-width:100%; border-radius:10px; box-shadow:0 6px 12px rgba(0,0,0,0.3);">
              </div>
              <!-- Imagem da Play Store -->
              <div style="text-align:center; margin:20px 0;">
                <img src="https://drive.google.com/uc?export=view&id=18iChr1eHmuvXzN0qSpl0OnEJe_a_qsmn" alt="Google Play Store" width="180" style="max-width:100%; border-radius:8px; box-shadow:0 4px 8px rgba(0,0,0,0.3);">
              </div>
              <p style="margin:0 0 20px 0; font-size:16px; line-height:1.7; font-weight:600; color:#1a73e8;">
                Com o AMSync Ads você poderá:
              </p>
              <div style="margin:0 0 20px 0; padding:15px; background:linear-gradient(to right, #111111, #222222); border-radius:8px; border-left:4px solid #1a73e8;">
                <div style="margin-bottom:12px; display:flex; align-items:center;">
                  <div style="width:24px; height:24px; background:#1a73e8; border-radius:50%; display:flex; align-items:center; justify-content:center; margin-right:10px; color:white; font-weight:bold;">✓</div>
                  <div style="font-size:15px; line-height:1.5; color:#ffffff;">Automatizar envios e atendimentos no WhatsApp</div>
                </div>
                <div style="margin-bottom:12px; display:flex; align-items:center;">
                  <div style="width:24px; height:24px; background:#34a853; border-radius:50%; display:flex; align-items:center; justify-content:center; margin-right:10px; color:white; font-weight:bold;">✓</div>
                  <div style="font-size:15px; line-height:1.5; color:#ffffff;">Responder mais rápido com mensagens inteligentes</div>
                </div>
                <div style="display:flex; align-items:center;">
                  <div style="width:24px; height:24px; background:#fbbc05; border-radius:50%; display:flex; align-items:center; justify-content:center; margin-right:10px; color:white; font-weight:bold;">✓</div>
                  <div style="font-size:15px; line-height:1.5; color:#ffffff;">Economizar tempo e escalar sua comunicação</div>
                </div>
              </div>
              <!-- Botões de ação -->
              <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:15px; margin:20px 0 24px 0;">
                <!-- Botão Play Store -->
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td bgcolor="#1a73e8" style="border-radius:30px; text-align:center; box-shadow:0 4px 8px rgba(0,0,0,0.5); background:linear-gradient(45deg, #1a73e8, #34a853);">
                      <a href="https://play.google.com/store/apps/details?id=com.amsync.assistente" style="display:inline-block; padding:16px 24px; font-size:15px; font-weight:700; color:#ffffff; text-decoration:none; text-transform:uppercase; letter-spacing:1px;">Baixar na Play Store <img src="https://drive.google.com/uc?export=view&id=18iChr1eHmuvXzN0qSpl0OnEJe_a_qsmn" alt="Play Store" width="20" style="vertical-align:middle; margin-left:5px;"></a>
                    </td>
                  </tr>
                </table>
                <!-- Botão YouTube -->
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td bgcolor="#ff0000" style="border-radius:30px; text-align:center; box-shadow:0 4px 8px rgba(0,0,0,0.5);">
                      <a href="https://www.youtube.com/channel/UCVbw-wyJA6eTYPnZXuUGO9A" style="display:inline-block; padding:16px 24px; font-size:15px; font-weight:700; color:#ffffff; text-decoration:none; text-transform:uppercase; letter-spacing:1px;">Canal YouTube <img src="https://drive.google.com/uc?export=view&id=1pLLuhuUN7ICKdkzMVUpyAwCQsKxKIp40" alt="YouTube" width="20" style="vertical-align:middle; margin-left:5px;"></a>
                    </td>
                  </tr>
                </table>
                <!-- Botão WhatsApp -->
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td bgcolor="#25D366" style="border-radius:30px; text-align:center; box-shadow:0 4px 8px rgba(0,0,0,0.5);">
                      <a href="https://chat.whatsapp.com/Get3hZG2Pcz0tAoPPZfnud" style="display:inline-block; padding:16px 24px; font-size:15px; font-weight:700; color:#ffffff; text-decoration:none; text-transform:uppercase; letter-spacing:1px;">Grupo WhatsApp <span style="margin-left:5px;">→</span></a>
                    </td>
                  </tr>
                </table>
              </div>
              <p style="margin:0 0 15px 0; font-size:15px; line-height:1.7; color:#cccccc;">
                Caso prefira, copie e cole este link no seu navegador:<br>
                <a href="https://play.google.com/store/apps/details?id=com.amsync.assistente" style="color:#1a73e8; text-decoration:underline;">https://play.google.com/store/apps/details?id=com.amsync.assistente</a>
              </p>
              
              <!-- Botão WhatsApp adicional -->
              <div style="text-align:center; margin:0 0 24px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0" style="display:inline-block;">
                  <tr>
                    <td bgcolor="#25D366" style="border-radius:30px; text-align:center; box-shadow:0 4px 8px rgba(0,0,0,0.5);">
                      <a href="https://chat.whatsapp.com/Get3hZG2Pcz0tAoPPZfnud" style="display:inline-block; padding:12px 20px; font-size:14px; font-weight:700; color:#ffffff; text-decoration:none; text-transform:uppercase; letter-spacing:1px;">Entrar no Grupo <img src="https://drive.google.com/uc?export=view&id=1rNh1HFiRnMNEIAkgVg60yZF_WtD3dAZq" alt="WhatsApp" width="20" style="vertical-align:middle; margin-left:5px;"></a>
                    </td>
                  </tr>
                </table>
              </div>
              <div style="height:1px; background:#333333; width:100%; margin:4px 0 16px 0;"></div>
              <p style="margin:0 0 8px 0; font-size:15px; line-height:1.7; color:#cccccc;">
                Obrigado por confiar na inovação.<br>
                <b style="color:#ffffff;">Equipe AMSync</b>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 24px 24px 24px; background:linear-gradient(to bottom, #111111, #000000); color:#999999; font-size:12px; line-height:1.6; border-top:1px solid #333333;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding-bottom:15px;">
                    <a href="https://amsync.com.br" style="display:inline-block;">
                      <img src="https://drive.google.com/uc?export=view&id=18AbKEFy5jYbsHL6zwXnFeZzvUK-wJDQu" alt="AMSync" width="40" height="40" style="border-radius:50%; border:2px solid #1a73e8;">
                    </a>
                  </td>
                </tr>
                <tr>
                  <td align="center">
                    <p style="margin:0 0 10px 0; color:#999999;">Você recebeu este e-mail porque faz parte da nossa base de contatos.</p>
                    <p style="margin:0 0 10px 0; color:#999999;">Siga-nos nas redes sociais para ficar por dentro das novidades!</p>
                    <!-- Segunda imagem do WhatsApp -->
                    <div style="text-align:center; margin:15px 0;">
                      <img src="https://drive.google.com/uc?export=view&id=1rNh1HFiRnMNEIAkgVg60yZF_WtD3dAZq" alt="WhatsApp" width="150" style="max-width:100%; border-radius:8px; box-shadow:0 4px 8px rgba(0,0,0,0.3);">
                    </div>
                    <div style="margin:10px 0;">
                      <a href="https://facebook.com/amsync" style="display:inline-block; margin:0 5px; color:#1a73e8; text-decoration:none;">Facebook</a> • 
                      <a href="https://instagram.com/amsync" style="display:inline-block; margin:0 5px; color:#1a73e8; text-decoration:none;">Instagram</a> • 
                      <a href="https://www.youtube.com/channel/UCVbw-wyJA6eTYPnZXuUGO9A" style="display:inline-block; margin:0 5px; color:#ff0000; text-decoration:none;">YouTube <img src="https://drive.google.com/uc?export=view&id=1pLLuhuUN7ICKdkzMVUpyAwCQsKxKIp40" alt="YouTube" width="12" style="vertical-align:middle;"></a> • 
                      <a href="https://linkedin.com/company/amsync" style="display:inline-block; margin:0 5px; color:#1a73e8; text-decoration:none;">LinkedIn</a>
                    </div>
                    <p style="margin:10px 0 0 0; color:#999999;">© ${new Date().getFullYear()} AMSync. Todos os direitos reservados.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
`;


// ======================
// LER LISTA DE EMAILS
// ======================
const emails = fs.readFileSync("firebase_emails1.csv", "utf-8")
  .split("\n")
  .map(linha => linha.trim())
  .filter(linha => linha.length > 0);

console.log("Total de destinatários:", emails.length);

// ======================
// ENVIAR EMAILS
// ======================
(async () => {
  for (const email of emails) {
    try {
      await transporter.sendMail({
        from: remetente,
        to: email,
        subject: assunto,
        html: mensagemHTML
      });
      console.log("Enviado para:", email);
    } catch (err) {
      console.error("Erro ao enviar para:", email, err.message);
    }
  }
})();
