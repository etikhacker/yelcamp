const MONTHS_AZ = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avqust",
  "sentyabr",
  "oktyabr",
  "noyabr",
  "dekabr",
];

function formatDateAz(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return `${date.getDate()} ${MONTHS_AZ[date.getMonth()]} ${date.getFullYear()}`;
}

function formatPriceAz(value) {
  const number = Number(value) || 0;
  return `${number.toFixed(2).replace(/\.00$/, "")} ₼`;
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function layout({ heading, intro, rows = [], cta, footer }) {
  const rowsHtml = rows
    .map(
      (row) => `
          <tr>
            <td style="padding:8px 0;color:#5b6b62;font-size:14px;">${escapeHtml(row.label)}</td>
            <td style="padding:8px 0;color:#16281f;font-size:14px;font-weight:600;text-align:right;">${escapeHtml(
              row.value
            )}</td>
          </tr>`
    )
    .join("");

  const ctaHtml = cta
    ? `<p style="margin:28px 0 0;">
            <a href="${escapeHtml(cta.url)}" style="display:inline-block;background:#1f6f4a;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px;">${escapeHtml(
              cta.label
            )}</a>
          </p>
          <p style="margin:16px 0 0;color:#5b6b62;font-size:12px;word-break:break-all;">${escapeHtml(cta.url)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="az">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:24px;background:#f2f4f1;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#16281f;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;border:1px solid #dfe5df;">
      <tr>
        <td style="padding:28px 28px 8px;">
          <span style="display:inline-block;background:#1f6f4a;color:#ffffff;border-radius:8px;padding:6px 10px;font-weight:700;font-size:14px;">YC</span>
          <span style="font-weight:700;font-size:16px;margin-left:8px;">YellCamp</span>
        </td>
      </tr>
      <tr>
        <td style="padding:8px 28px 0;">
          <h1 style="margin:12px 0 8px;font-size:22px;line-height:1.3;">${escapeHtml(heading)}</h1>
          <p style="margin:0 0 16px;color:#3f4f46;font-size:15px;line-height:1.6;">${intro}</p>
          ${rows.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e6ebe6;border-bottom:1px solid #e6ebe6;margin:8px 0 0;">${rowsHtml}</table>` : ""}
          ${ctaHtml}
        </td>
      </tr>
      <tr>
        <td style="padding:22px 28px 28px;">
          <p style="margin:0;color:#7a8880;font-size:12px;line-height:1.6;">${footer || "Bu məktubu YellCamp hesabınızdakı əməliyyat üçün göndərdik."}</p>
          <p style="margin:8px 0 0;color:#7a8880;font-size:12px;">YellCamp — Azərbaycanın gəzməli-görməli yerləri</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function passwordResetEmail({ name, link, expiresInMinutes = 30 }) {
  const heading = "Şifrə bərpası";
  const intro = `Salam, ${escapeHtml(name || "hörmətli istifadəçi")}. Hesabınız üçün şifrə bərpası tələb olundu. Aşağıdakı düymə ilə yeni şifrə təyin edə bilərsiniz.`;

  return {
    subject: "YellCamp — şifrə bərpası",
    html: layout({
      heading,
      intro,
      rows: [{ label: "Linkin etibarlılıq müddəti", value: `${expiresInMinutes} dəqiqə` }],
      cta: { label: "Şifrəni yenilə", url: link },
      footer:
        "Əgər bu tələbi siz göndərməmisinizsə, məktubu nəzərə almayın — şifrəniz dəyişməyəcək.",
    }),
    text: [
      "Salam, " + (name || "hörmətli istifadəçi") + ".",
      "YellCamp hesabınız üçün şifrə bərpası tələb olundu.",
      "Yeni şifrə təyin etmək üçün bu linki açın:",
      link,
      "",
      `Link ${expiresInMinutes} dəqiqə etibarlıdır və yalnız bir dəfə istifadə oluna bilər.`,
      "Tələbi siz göndərməmisinizsə, məktubu nəzərə almayın.",
    ].join("\n"),
  };
}

function emailVerificationEmail({ name, link, expiresInHours = 24 }) {
  return {
    subject: "YellCamp — e-poçt ünvanınızı təsdiqləyin",
    html: layout({
      heading: "E-poçt ünvanını təsdiqlə",
      intro: `Salam, ${escapeHtml(
        name || "hörmətli istifadəçi"
      )}. Qeydiyyatı tamamlamaq üçün e-poçt ünvanınızı təsdiqləyin.`,
      rows: [{ label: "Linkin etibarlılıq müddəti", value: `${expiresInHours} saat` }],
      cta: { label: "E-poçtu təsdiqlə", url: link },
      footer: "Bu link bir dəfə işləyir. Tələbi siz göndərməmisinizsə, məktubu nəzərə almayın.",
    }),
    text: [
      "Salam, " + (name || "hörmətli istifadəçi") + ".",
      "YellCamp qeydiyyatınızı tamamlamaq üçün e-poçt ünvanınızı təsdiqləyin:",
      link,
      "",
      `Link ${expiresInHours} saat etibarlıdır.`,
    ].join("\n"),
  };
}

function bookingConfirmationEmail({
  name,
  reference,
  type,
  itemTitle,
  visitDate,
  peopleCount,
  totalPrice,
  transactionId,
  paid,
}) {
  const isTour = type === "tour";
  const heading = paid ? "Ödənişiniz uğurla tamamlandı" : "Rezervasiyanız yaradıldı";
  const intro = paid
    ? `Salam, ${escapeHtml(
        name || "hörmətli istifadəçi"
      )}. Rezervasiyanız üçün ödəniş qəbul edildi. Təfərrüatlar aşağıda göstərilib.`
    : `Salam, ${escapeHtml(
        name || "hörmətli istifadəçi"
      )}. Rezervasiyanız yaradıldı. Ödənişi tamamlamaq üçün hesabınıza daxil olun.`;

  const rows = [
    { label: "Rezervasiya nömrəsi", value: reference },
    { label: isTour ? "Tur paketi" : "Yer", value: itemTitle },
    { label: isTour ? "Yola düşmə tarixi" : "Ziyarət tarixi", value: formatDateAz(visitDate) },
    { label: "Qonaq sayı", value: `${peopleCount} nəfər` },
    { label: "Ümumi məbləğ", value: formatPriceAz(totalPrice) },
    { label: "Status", value: paid ? "Ödənilib" : "Ödəniş gözlənilir" },
  ];

  if (transactionId) {
    rows.push({ label: "Tranzaksiya nömrəsi", value: transactionId });
  }

  return {
    subject: `${heading} — ${reference}`,
    html: layout({ heading, intro, rows }),
    text: [
      `Salam, ${name || "hörmətli istifadəçi"}.`,
      heading + ".",
      "",
      ...rows.map((row) => `${row.label}: ${row.value}`),
      "",
      "Rezervasiyalarınızı hesabınızın \"Rezervasiyalar\" bölməsindən izləyə bilərsiniz.",
    ].join("\n"),
  };
}

module.exports = {
  passwordResetEmail,
  emailVerificationEmail,
  bookingConfirmationEmail,
  formatDateAz,
  formatPriceAz,
};
