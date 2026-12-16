export default {
  async email(message, env) {
    const raw = await new Response(message.raw).text();
    const endpoint =
      (env && env.ARCMAIL_WEBHOOK_URL) ||
      "https://arcmail-12d0.onrender.com/api/v1/email/inbound";

    const headers = {
      "Content-Type": "application/json",
    };

    if (env && env.INBOUND_WEBHOOK_SECRET) {
      headers["X-ArcMail-Secret"] = env.INBOUND_WEBHOOK_SECRET;
    }

    const resp = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        to: message.to,
        from: message.from,
        subject: message.headers.get("subject") || "",
        raw,
      }),
    });

    if (!resp.ok) {
      message.setReject(`ArcMail inbound relay error (${resp.status})`);
    }
  },
};
